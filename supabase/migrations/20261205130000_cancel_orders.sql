-- Cancelar en vez de borrar.
--   Las notas ya no se eliminan: se marcan como canceladas y conservan folio, importes y
--   bitácora. Salen de la lista y del resumen, el cliente deja de contarlas y ya no aceptan
--   cambios de etapa ni de pago. El rastreo público muestra que la nota fue cancelada.

alter table public.orders
  add column cancelled_at      timestamptz,
  add column cancelled_by_name text not null default '',
  add column cancel_reason     text not null default '' check (length(cancel_reason) <= 200);

create index orders_active_idx on public.orders (created_at desc) where cancelled_at is null;

create function public.cancel_order(p_order_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_folio integer; v_name text; v_customer uuid; v_reason text := left(trim(coalesce(p_reason, '')), 200);
begin
  if not private.is_admin() then raise exception 'Solo el administrador puede cancelar pedidos' using errcode = '42501'; end if;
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

-- Ya no se borran pedidos desde la app.
drop function public.delete_order(uuid);

create or replace function public.set_order_status(p_order_id uuid, p_status public.order_status) returns void
language plpgsql security definer set search_path = '' as $$
declare v_folio integer;
begin
  if not private.is_staff() then raise exception 'No autorizado' using errcode = '42501'; end if;
  if exists (select 1 from public.orders where id = p_order_id and cancelled_at is not null) then
    raise exception 'El pedido está cancelado' using errcode = '22023';
  end if;
  update public.orders set status = p_status where id = p_order_id and status <> p_status returning folio into v_folio;
  if v_folio is null then return; end if;
  insert into public.order_status_events (order_id, status) values (p_order_id, p_status)
    on conflict (order_id, status) do update set at = now();
  perform private.audit('Etapa actualizada', v_folio, '→ ' || initcap(p_status::text));
end $$;

create or replace function public.set_order_payment(p_order_id uuid, p_status public.payment_status, p_advance numeric) returns void
language plpgsql security definer set search_path = '' as $$
declare v_folio integer; v_advance numeric;
begin
  if not private.is_staff() then raise exception 'No autorizado' using errcode = '42501'; end if;
  if exists (select 1 from public.orders where id = p_order_id and cancelled_at is not null) then
    raise exception 'El pedido está cancelado' using errcode = '22023';
  end if;
  update public.orders
     set payment_status = p_status,
         advance_paid = case p_status
           when 'pagado' then total
           when 'anticipo' then least(total, greatest(round(coalesce(p_advance, 0), 2), 0))
           else 0 end
   where id = p_order_id
   returning folio, advance_paid into v_folio, v_advance;
  if v_folio is null then raise exception 'Pedido no encontrado' using errcode = '22023'; end if;
  perform private.audit('Pago actualizado', v_folio,
    case p_status when 'anticipo' then 'Anticipo ' || private.money(v_advance) else initcap(p_status::text) end);
end $$;

create or replace function public.track_order(p_folio integer, p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_ip text := private.request_ip();
  v_folio_key text := coalesce(p_folio::text, '');
  v_order public.orders;
begin
  if private.rate_locked('track', v_ip, 20, 2147483647)
     or private.rate_locked('track_folio', v_folio_key, 10, 2147483647) then
    raise exception 'Demasiados intentos. Espera unos minutos.' using errcode = 'P0429';
  end if;

  select * into v_order from public.orders
   where folio = p_folio and code = upper(trim(coalesce(p_code, '')));

  if v_order.id is null then
    insert into private.auth_attempts (kind, ip, success) values ('track', v_ip, false), ('track_folio', v_folio_key, false);
    return null;
  end if;

  return jsonb_build_object(
    'id', v_order.id, 'folio', v_order.folio, 'code', v_order.code,
    'customer_name', v_order.customer_name, 'service_type', v_order.service_type,
    'delivery_fee', v_order.delivery_fee, 'delivery_date', v_order.delivery_date,
    'delivery_time', to_char(v_order.delivery_time, 'HH24:MI'),
    'subtotal', v_order.subtotal, 'discount_key', v_order.discount_key,
    'discount_pct', v_order.discount_pct, 'discount_amount', v_order.discount_amount,
    'total', v_order.total, 'payment_status', v_order.payment_status,
    'advance_paid', v_order.advance_paid, 'customer_notes', v_order.customer_notes,
    'status', v_order.status, 'created_at', v_order.created_at, 'updated_at', v_order.updated_at,
    'cancelled', v_order.cancelled_at is not null,
    'items', coalesce((select jsonb_agg(jsonb_build_object(
                'name', i.name, 'unit', i.unit, 'qty', i.qty, 'unit_price', i.unit_price,
                'subtotal', i.subtotal, 'breakdown', i.breakdown) order by i.position)
              from public.order_items i where i.order_id = v_order.id), '[]'::jsonb),
    'events', coalesce((select jsonb_object_agg(e.status, e.at)
              from public.order_status_events e where e.order_id = v_order.id), '{}'::jsonb)
  );
end $$;

revoke all on function public.cancel_order(uuid, text) from public, anon;
grant execute on function public.cancel_order(uuid, text) to authenticated;
