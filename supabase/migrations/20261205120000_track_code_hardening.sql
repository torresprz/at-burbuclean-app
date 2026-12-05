-- Rastreo público más difícil de adivinar.
--   * Claves nuevas de 6 caracteres (~1,070 millones de combinaciones, antes ~1 millón).
--     Las notas existentes conservan su clave de 4 y siguen funcionando.
--   * Límite por folio además del límite por IP: x-forwarded-for lo puede mandar el cliente,
--     así que rotar IPs ya no sirve para adivinar la clave de un folio concreto.

alter table public.orders drop constraint orders_code_check;
alter table public.orders add constraint orders_code_check check (code ~ '^[A-HJ-NP-Z2-9]{4}([A-HJ-NP-Z2-9]{2})?$');

create or replace function private.gen_code() returns text
language plpgsql volatile set search_path = '' as $$
declare
  v_abc constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_bytes bytea := extensions.gen_random_bytes(6);
  v_out text := '';
begin
  for i in 0..5 loop
    v_out := v_out || substr(v_abc, (get_byte(v_bytes, i) % 32) + 1, 1);
  end loop;
  return v_out;
end $$;

alter table private.auth_attempts drop constraint auth_attempts_kind_check;
alter table private.auth_attempts add constraint auth_attempts_kind_check
  check (kind in ('pin', 'track', 'track_folio', 'passkey', 'enroll', 'recovery'));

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
    'items', coalesce((select jsonb_agg(jsonb_build_object(
                'name', i.name, 'unit', i.unit, 'qty', i.qty, 'unit_price', i.unit_price,
                'subtotal', i.subtotal, 'breakdown', i.breakdown) order by i.position)
              from public.order_items i where i.order_id = v_order.id), '[]'::jsonb),
    'events', coalesce((select jsonb_object_agg(e.status, e.at)
              from public.order_status_events e where e.order_id = v_order.id), '{}'::jsonb)
  );
end $$;
