-- Registro de pagos.
--   Cada abono queda guardado con fecha, monto, método (efectivo / tarjeta / transferencia)
--   y quién lo cobró. orders.advance_paid y orders.payment_status pasan a ser un resultado
--   del registro (los calcula el servidor), así que nota, rastreo y lista no cambian.
--   Los pagos no se borran: el administrador los anula. Una orden con pagos vigentes no se
--   puede cancelar (primero se anulan, para que el corte de caja cuadre).
--   sales_summary calcula el resumen en el servidor por periodo (sin el límite de 500 órdenes).

create type public.payment_method as enum ('efectivo', 'tarjeta', 'transferencia');

create table public.order_payments (
  id                 uuid primary key default gen_random_uuid(),
  order_id           uuid not null references public.orders (id) on delete cascade,
  amount             numeric(10,2) not null check (amount > 0),
  method             public.payment_method,          -- null: pagos anteriores al registro
  received_at        timestamptz not null default now(),
  received_by_member uuid references private.staff_members (id) on delete set null,
  received_by_name   text not null default '',
  voided_at          timestamptz,
  voided_by_name     text not null default ''
);
create index order_payments_order_idx on public.order_payments (order_id);
create index order_payments_received_idx on public.order_payments (received_at) where voided_at is null;

alter table public.order_payments enable row level security;
revoke all on public.order_payments from anon, authenticated;
grant select on public.order_payments to authenticated;
create policy payments_staff_read on public.order_payments for select to authenticated using ((select private.is_staff()));

-- Pagos que ya existían: un registro por orden con la fecha de la orden y método sin especificar.
insert into public.order_payments (order_id, amount, method, received_at, received_by_name)
select id, advance_paid, null, created_at, created_by_name from public.orders where advance_paid > 0;

-- -----------------------------------------------------------------------------
-- Estado de pago derivado del registro
-- -----------------------------------------------------------------------------
create function private.refresh_order_payment(p_order_id uuid) returns void
language sql security definer set search_path = '' as $$
  update public.orders o
     set advance_paid = least(o.total, p.paid),
         payment_status = case when p.paid >= o.total then 'pagado'::public.payment_status
                               when p.paid > 0 then 'anticipo'::public.payment_status
                               else 'pendiente'::public.payment_status end
    from (select coalesce(sum(amount), 0) as paid from public.order_payments
           where order_id = p_order_id and voided_at is null) p
   where o.id = p_order_id
$$;

create function private.method_label(p public.payment_method) returns text
language sql immutable set search_path = '' as $$
  select coalesce(initcap(p::text), 'Sin especificar')
$$;

create function public.add_order_payment(p_order_id uuid, p_amount numeric, p_method public.payment_method) returns void
language plpgsql security definer set search_path = '' as $$
declare v_order public.orders; v_amount numeric := round(coalesce(p_amount, 0), 2); v_member uuid := private.current_member_id();
begin
  if not private.is_staff() then raise exception 'No autorizado' using errcode = '42501'; end if;
  if p_method is null then raise exception 'Elige el método de pago' using errcode = '22023'; end if;
  select * into v_order from public.orders where id = p_order_id for update;
  if v_order.id is null then raise exception 'Orden no encontrada' using errcode = '22023'; end if;
  if v_order.cancelled_at is not null then raise exception 'La orden está cancelada' using errcode = '22023'; end if;
  if v_amount <= 0 then raise exception 'Escribe el monto del pago' using errcode = '22023'; end if;
  if v_amount > round(v_order.total - v_order.advance_paid, 2) then
    raise exception 'El pago es mayor al saldo (%)', private.money(v_order.total - v_order.advance_paid) using errcode = '22023';
  end if;

  insert into public.order_payments (order_id, amount, method, received_by_member, received_by_name)
  values (p_order_id, v_amount, p_method,
          v_member, coalesce((select display_name from private.staff_members where id = v_member), ''));
  perform private.refresh_order_payment(p_order_id);
  perform private.audit('Pago registrado', v_order.folio, private.money(v_amount) || ' · ' || private.method_label(p_method));
end $$;

create function public.void_order_payment(p_payment_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_pay public.order_payments; v_folio integer;
begin
  if not private.is_admin() then raise exception 'Solo el administrador puede anular pagos' using errcode = '42501'; end if;
  update public.order_payments
     set voided_at = now(),
         voided_by_name = coalesce((select display_name from private.staff_members where id = private.current_member_id()), '')
   where id = p_payment_id and voided_at is null
   returning * into v_pay;
  if v_pay.id is null then raise exception 'El pago no existe o ya estaba anulado' using errcode = '22023'; end if;
  perform private.refresh_order_payment(v_pay.order_id);
  select folio into v_folio from public.orders where id = v_pay.order_id;
  perform private.audit('Pago anulado', v_folio, private.money(v_pay.amount) || ' · ' || private.method_label(v_pay.method));
end $$;

-- El pago ya no se "fija": se registra o se anula.
drop function public.set_order_payment(uuid, public.payment_status, numeric);

-- -----------------------------------------------------------------------------
-- Crear orden: el pago inicial (pagado / anticipo) entra al registro con su método
-- -----------------------------------------------------------------------------
create or replace function public.create_order(p_input jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_items jsonb := coalesce(p_input -> 'items', '[]'::jsonb);
  v_item jsonb; v_svc public.services; v_line record;
  v_lines jsonb := '[]'::jsonb;
  v_subtotal numeric := 0; v_pct smallint; v_discount numeric; v_fee numeric := 0; v_total numeric;
  v_service_type public.service_type := coalesce(p_input ->> 'service_type', 'mostrador')::public.service_type;
  v_discount_key public.discount_key := coalesce(p_input ->> 'discount_key', 'none')::public.discount_key;
  v_payment public.payment_status := coalesce(p_input ->> 'payment_status', 'pendiente')::public.payment_status;
  v_method public.payment_method := nullif(p_input ->> 'payment_method', '')::public.payment_method;
  v_advance numeric; v_folio integer; v_order_id uuid; v_code text := private.gen_code();
  v_name text := trim(coalesce(p_input ->> 'customer_name', ''));
  v_pos smallint := 0;
  v_member uuid := private.current_member_id();
begin
  if not private.is_staff() then raise exception 'No autorizado' using errcode = '42501'; end if;
  if v_name = '' then raise exception 'Escribe el nombre del cliente' using errcode = '22023'; end if;
  if jsonb_typeof(v_items) <> 'array' or jsonb_array_length(v_items) = 0 then
    raise exception 'Agrega al menos un servicio' using errcode = '22023';
  end if;
  if jsonb_array_length(v_items) > 60 then raise exception 'Demasiados conceptos' using errcode = '22023'; end if;

  for v_item in select * from jsonb_array_elements(v_items) loop
    select * into v_svc from public.services where id = (v_item ->> 'service_id')::uuid;
    if v_svc.id is null then raise exception 'Servicio no encontrado' using errcode = '22023'; end if;
    if coalesce((v_item ->> 'qty')::numeric, 0) <= 0 or (v_item ->> 'qty')::numeric > 999 then
      raise exception 'Cantidad inválida para %', v_svc.name using errcode = '22023';
    end if;
    select * into v_line from private.calc_line(v_svc.price, v_svc.unit, v_svc.extra_100g, (v_item ->> 'qty')::numeric);
    if v_line.qty <= 0 then raise exception 'Cantidad inválida para %', v_svc.name using errcode = '22023'; end if;
    v_pos := v_pos + 1;
    v_subtotal := v_subtotal + v_line.subtotal;
    v_lines := v_lines || jsonb_build_object('position', v_pos, 'service_id', v_svc.id, 'name', v_svc.name,
      'unit', v_svc.unit, 'qty', v_line.qty, 'unit_price', v_svc.price, 'extra_100g', v_svc.extra_100g,
      'subtotal', v_line.subtotal, 'breakdown', v_line.breakdown);
  end loop;

  v_subtotal := round(v_subtotal, 2);
  v_pct := private.discount_pct(v_discount_key);
  v_discount := round(v_subtotal * v_pct / 100.0, 2);
  if v_service_type = 'domicilio' then
    v_fee := round(greatest(coalesce((p_input ->> 'delivery_fee')::numeric, 0), 0), 2);
  end if;
  v_total := greatest(round(v_subtotal - v_discount + v_fee, 2), 0);
  v_advance := case v_payment
    when 'pagado' then v_total
    when 'anticipo' then least(v_total, greatest(round(coalesce((p_input ->> 'advance_paid')::numeric, 0), 2), 0))
    else 0 end;
  if v_advance > 0 and v_method is null then raise exception 'Elige el método de pago' using errcode = '22023'; end if;

  update public.settings set next_folio = next_folio + 1 where id = 1 returning next_folio - 1 into v_folio;
  insert into public.orders (folio, code, customer_name, customer_phone, service_type, delivery_fee,
      delivery_date, delivery_time, subtotal, discount_key, discount_pct, discount_amount, total,
      payment_status, advance_paid, customer_notes, internal_notes, created_by)
  values (v_folio, v_code, v_name, regexp_replace(coalesce(p_input ->> 'customer_phone', ''), '\D', '', 'g'),
      v_service_type, v_fee, nullif(p_input ->> 'delivery_date', '')::date, nullif(p_input ->> 'delivery_time', '')::time,
      v_subtotal, v_discount_key, v_pct, v_discount, v_total, 'pendiente', 0,
      trim(coalesce(p_input ->> 'customer_notes', '')), trim(coalesce(p_input ->> 'internal_notes', '')),
      private.jwt_role())
  returning id into v_order_id;

  insert into public.order_items (order_id, position, service_id, name, unit, qty, unit_price, extra_100g, subtotal, breakdown)
  select v_order_id, (l ->> 'position')::smallint, (l ->> 'service_id')::uuid, l ->> 'name', (l ->> 'unit')::public.service_unit,
         (l ->> 'qty')::numeric, (l ->> 'unit_price')::numeric, (l ->> 'extra_100g')::numeric,
         (l ->> 'subtotal')::numeric, l ->> 'breakdown'
    from jsonb_array_elements(v_lines) l;

  insert into public.order_status_events (order_id, status) values (v_order_id, 'recibido');

  if v_advance > 0 then
    insert into public.order_payments (order_id, amount, method, received_by_member, received_by_name)
    values (v_order_id, v_advance, v_method,
            v_member, coalesce((select display_name from private.staff_members where id = v_member), ''));
  end if;
  perform private.refresh_order_payment(v_order_id);

  perform private.audit('Nota creada', v_folio, v_name || ' · ' || private.money(v_total)
    || case when v_advance > 0 then ' · pagó ' || private.money(v_advance) || ' ' || private.method_label(v_method) else '' end);

  return jsonb_build_object('id', v_order_id, 'folio', v_folio, 'code', v_code);
end $$;

-- -----------------------------------------------------------------------------
-- Cancelar: no si hay pagos vigentes
-- -----------------------------------------------------------------------------
create or replace function public.cancel_order(p_order_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_folio integer; v_name text; v_customer uuid; v_reason text := left(trim(coalesce(p_reason, '')), 200);
begin
  if not private.is_admin() then raise exception 'Solo el administrador puede cancelar pedidos' using errcode = '42501'; end if;
  if exists (select 1 from public.order_payments where order_id = p_order_id and voided_at is null) then
    raise exception 'La orden tiene pagos registrados. Anúlalos primero desde «Pago».' using errcode = '22023';
  end if;
  update public.orders
     set cancelled_at = now(),
         cancelled_by_name = coalesce((select display_name from private.staff_members where id = private.current_member_id()), ''),
         cancel_reason = v_reason
   where id = p_order_id and cancelled_at is null
   returning folio, customer_name, customer_id into v_folio, v_name, v_customer;
  if v_folio is null then raise exception 'El pedido no existe o ya estaba cancelado' using errcode = '22023'; end if;
  if v_customer is not null then
    update public.customers set orders_count = greatest(orders_count - 1, 0) where id = v_customer;
  end if;
  perform private.audit('Pedido cancelado', v_folio, v_name || case when v_reason <> '' then ' · ' || v_reason else '' end);
end $$;

-- -----------------------------------------------------------------------------
-- Resumen por periodo (p_from / p_to null = sin límite)
--   sold / orders / avg_ticket / stages: órdenes activas creadas en el periodo.
--   collected / by_method: pagos vigentes recibidos en el periodo (dinero que entró).
--   pending: saldo por cobrar de todas las órdenes activas (no depende del periodo).
-- -----------------------------------------------------------------------------
create function public.sales_summary(p_from timestamptz, p_to timestamptz) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v jsonb;
begin
  if not private.is_admin() then raise exception 'No autorizado' using errcode = '42501'; end if;
  with o as (
    select * from public.orders
     where cancelled_at is null
       and (p_from is null or created_at >= p_from) and (p_to is null or created_at < p_to)
  ), p as (
    select pay.* from public.order_payments pay
     where pay.voided_at is null
       and (p_from is null or pay.received_at >= p_from) and (p_to is null or pay.received_at < p_to)
  )
  select jsonb_build_object(
    'sold',       coalesce((select sum(total) from o), 0),
    'orders',     (select count(*) from o),
    'avg_ticket', coalesce((select round(avg(total), 2) from o), 0),
    'collected',  coalesce((select sum(amount) from p), 0),
    'by_method',  jsonb_build_object(
                    'efectivo',      coalesce((select sum(amount) from p where method = 'efectivo'), 0),
                    'tarjeta',       coalesce((select sum(amount) from p where method = 'tarjeta'), 0),
                    'transferencia', coalesce((select sum(amount) from p where method = 'transferencia'), 0),
                    'sin_metodo',    coalesce((select sum(amount) from p where method is null), 0)),
    'pending',    coalesce((select sum(total - advance_paid) from public.orders where cancelled_at is null), 0),
    'stages',     coalesce((select jsonb_object_agg(status, n) from (select status, count(*) as n from o group by status) s), '{}'::jsonb)
  ) into v;
  return v;
end $$;

revoke all on function private.refresh_order_payment(uuid), private.method_label(public.payment_method) from public;
revoke all on function public.add_order_payment(uuid, numeric, public.payment_method),
                       public.void_order_payment(uuid), public.sales_summary(timestamptz, timestamptz) from public, anon;
grant execute on function public.add_order_payment(uuid, numeric, public.payment_method),
                          public.void_order_payment(uuid), public.sales_summary(timestamptz, timestamptz) to authenticated;

