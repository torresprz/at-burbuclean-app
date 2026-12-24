-- Descuento a mano, en pesos o en porcentaje, solo para administradores.
-- Sustituye los descuentos por visita (15 % y 25 %), que nunca se usaron.
-- La app manda discount_type ('pesos' | 'porcentaje') y discount_value; sin ellos no hay descuento.
-- orders.discount_key se queda en 'none' para no romper las versiones de la app ya abiertas.

create or replace function public.create_order(p_input jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_items jsonb := coalesce(p_input -> 'items', '[]'::jsonb);
  v_item jsonb; v_svc public.services; v_line record;
  v_lines jsonb := '[]'::jsonb;
  v_subtotal numeric := 0; v_pct smallint := 0; v_discount numeric := 0; v_fee numeric := 0; v_total numeric;
  v_service_type public.service_type := coalesce(p_input ->> 'service_type', 'mostrador')::public.service_type;
  v_discount_type text := coalesce(p_input ->> 'discount_type', 'pesos');
  v_discount_value numeric := coalesce((p_input ->> 'discount_value')::numeric, 0);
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
  -- Descuento a mano: solo administradores, sobre los servicios (no sobre el envío).
  if v_discount_value <> 0 then
    if not private.is_admin() then raise exception 'Solo el administrador puede hacer descuentos' using errcode = '42501'; end if;
    if v_discount_type = 'porcentaje' then
      if v_discount_value not between 1 and 100 or v_discount_value <> trunc(v_discount_value) then
        raise exception 'El descuento debe ser un porcentaje entero de 1 a 100' using errcode = '22023';
      end if;
      v_pct := v_discount_value::smallint;
      v_discount := round(v_subtotal * v_pct / 100.0, 2);
    elsif v_discount_type = 'pesos' then
      v_discount := round(v_discount_value, 2);
      if v_discount <= 0 or v_discount > v_subtotal then
        raise exception 'El descuento no puede ser mayor al costo de los servicios' using errcode = '22023';
      end if;
    else
      raise exception 'Tipo de descuento inválido' using errcode = '22023';
    end if;
  end if;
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
      delivery_date, delivery_time, subtotal, discount_pct, discount_amount, total,
      payment_status, advance_paid, customer_notes, internal_notes, created_by)
  values (v_folio, v_code, v_name, regexp_replace(coalesce(p_input ->> 'customer_phone', ''), '\D', '', 'g'),
      v_service_type, v_fee, nullif(p_input ->> 'delivery_date', '')::date, nullif(p_input ->> 'delivery_time', '')::time,
      v_subtotal, v_pct, v_discount, v_total, 'pendiente', 0,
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
    || case when v_discount > 0 then ' · descuento ' || private.money(v_discount) || case when v_pct > 0 then ' (' || v_pct || '%)' else '' end else '' end
    || case when v_advance > 0 then ' · pagó ' || private.money(v_advance) || ' ' || private.method_label(v_method) else '' end);

  return jsonb_build_object('id', v_order_id, 'folio', v_folio, 'code', v_code);
end $$;

drop function private.discount_pct(public.discount_key);
