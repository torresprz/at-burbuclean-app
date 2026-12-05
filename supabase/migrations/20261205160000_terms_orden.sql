-- Términos uniformes: "orden" para el trabajo y "nota" solo para el comprobante.
-- Se actualizan los mensajes de error y los nombres de la bitácora para entradas nuevas.
-- Las entradas anteriores de la bitácora no se modifican (son historial).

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

  perform private.audit('Orden creada', v_folio, v_name || ' · ' || private.money(v_total)
    || case when v_advance > 0 then ' · pagó ' || private.money(v_advance) || ' ' || private.method_label(v_method) else '' end);

  return jsonb_build_object('id', v_order_id, 'folio', v_folio, 'code', v_code);
end $$;

create or replace function public.cancel_order(p_order_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_folio integer; v_name text; v_customer uuid; v_reason text := left(trim(coalesce(p_reason, '')), 200);
begin
  if not private.is_admin() then raise exception 'Solo el administrador puede cancelar órdenes' using errcode = '42501'; end if;
  if exists (select 1 from public.order_payments where order_id = p_order_id and voided_at is null) then
    raise exception 'La orden tiene pagos registrados. Anúlalos primero desde «Pago».' using errcode = '22023';
  end if;
  update public.orders
     set cancelled_at = now(),
         cancelled_by_name = coalesce((select display_name from private.staff_members where id = private.current_member_id()), ''),
         cancel_reason = v_reason
   where id = p_order_id and cancelled_at is null
   returning folio, customer_name, customer_id into v_folio, v_name, v_customer;
  if v_folio is null then raise exception 'La orden no existe o ya estaba cancelada' using errcode = '22023'; end if;
  if v_customer is not null then
    update public.customers set orders_count = greatest(orders_count - 1, 0) where id = v_customer;
  end if;
  perform private.audit('Orden cancelada', v_folio, v_name || case when v_reason <> '' then ' · ' || v_reason else '' end);
end $$;

create or replace function public.set_order_status(p_order_id uuid, p_status public.order_status) returns void
language plpgsql security definer set search_path = '' as $$
declare v_folio integer;
begin
  if not private.is_staff() then raise exception 'No autorizado' using errcode = '42501'; end if;
  if exists (select 1 from public.orders where id = p_order_id and cancelled_at is not null) then
    raise exception 'La orden está cancelada' using errcode = '22023';
  end if;
  update public.orders set status = p_status where id = p_order_id and status <> p_status returning folio into v_folio;
  if v_folio is null then return; end if;
  insert into public.order_status_events (order_id, status) values (p_order_id, p_status)
    on conflict (order_id, status) do update set at = now();
  perform private.audit('Etapa actualizada', v_folio, '→ ' || initcap(p_status::text));
end $$;
