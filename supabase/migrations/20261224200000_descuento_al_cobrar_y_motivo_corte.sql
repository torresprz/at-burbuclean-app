-- 1) Descuento en una orden ya creada (p. ej. al cobrar). Sustituye el que tuviera; 0 lo quita.
--    Lo puede hacer todo el personal y queda en la bitácora. No toca los pagos registrados.
create function public.set_order_discount(p_order_id uuid, p_type text, p_value numeric) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_o public.orders; v_value numeric := round(coalesce(p_value, 0), 2); v_pct smallint := 0; v_discount numeric; v_total numeric;
begin
  if not private.is_staff() then raise exception 'No autorizado' using errcode = '42501'; end if;
  select * into v_o from public.orders where id = p_order_id for update;
  if v_o.id is null then raise exception 'Orden no encontrada' using errcode = '22023'; end if;
  if v_o.cancelled_at is not null then raise exception 'La orden está cancelada' using errcode = '22023'; end if;

  if p_type = 'porcentaje' then
    if v_value not between 0 and 100 or v_value <> trunc(v_value) then
      raise exception 'El descuento debe ser un porcentaje entero de 1 a 100' using errcode = '22023';
    end if;
    v_pct := v_value::smallint;
    v_discount := round(v_o.subtotal * v_pct / 100.0, 2);
  elsif p_type = 'pesos' then
    v_discount := v_value;
    if v_discount < 0 or v_discount > v_o.subtotal then
      raise exception 'El descuento no puede ser mayor al costo de los servicios' using errcode = '22023';
    end if;
  else
    raise exception 'Tipo de descuento inválido' using errcode = '22023';
  end if;

  v_total := round(v_o.subtotal - v_discount + v_o.delivery_fee, 2);
  if v_total < v_o.advance_paid then
    raise exception 'El descuento es mayor al saldo: el cliente ya pagó %', private.money(v_o.advance_paid) using errcode = '22023';
  end if;

  update public.orders set discount_pct = v_pct, discount_amount = v_discount, total = v_total where id = p_order_id;
  perform private.refresh_order_payment(p_order_id);
  perform private.audit(case when v_discount > 0 then 'Descuento guardado' else 'Descuento quitado' end, v_o.folio,
    case when v_discount > 0 then private.money(v_discount) || case when v_pct > 0 then ' (' || v_pct || '%)' else '' end || ' · ' else '' end
    || 'total ' || private.money(v_o.total) || ' → ' || private.money(v_total));

  return (select jsonb_build_object('discount_pct', discount_pct, 'discount_amount', discount_amount, 'total', total,
                                    'advance_paid', advance_paid, 'payment_status', payment_status)
            from public.orders where id = p_order_id);
end $$;

revoke all on function public.set_order_discount(uuid, text, numeric) from public, anon;
grant execute on function public.set_order_discount(uuid, text, numeric) to authenticated;

-- 2) Si la caja no cuadra por $1 o más, el corte exige un motivo. El mensaje no dice cuánto falta
--    ni sobra, para no romper el corte a ciegas. Lo demás es igual a la versión anterior.
create or replace function public.close_cash(p_counted numeric, p_notes text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_s public.cash_sessions; v_counted numeric := round(coalesce(p_counted, -1), 2);
        v_sales numeric; v_out numeric; v_expected numeric; v_member uuid := private.current_member_id();
        v_notes text := left(trim(coalesce(p_notes, '')), 300);
begin
  if not private.is_staff() then raise exception 'No autorizado' using errcode = '42501'; end if;
  if v_counted < 0 then raise exception 'Escribe cuánto hay en la caja' using errcode = '22023'; end if;
  select * into v_s from public.cash_sessions where closed_at is null order by business_date limit 1 for update;
  if v_s.id is null then raise exception 'No hay caja abierta' using errcode = '22023'; end if;
  v_sales := private.cash_sales_for(v_s.business_date);
  v_out := private.cash_out_for(v_s.id);
  v_expected := v_s.opening_amount + v_sales - v_out;
  if abs(v_counted - v_expected) >= 1 and v_notes = '' then
    raise exception 'La caja no cuadra. Cuenta otra vez o escribe el motivo.' using errcode = '22023';
  end if;
  update public.cash_sessions
     set closed_at = now(), closed_by_member = v_member, closed_by_name = private.member_name(v_member),
         cash_sales = v_sales, cash_out = v_out, expected_amount = v_expected,
         counted_amount = v_counted, difference = v_counted - v_expected, notes = v_notes
   where id = v_s.id;
  perform private.audit('Corte de caja', null,
    'Esperado ' || private.money(v_expected) || ' · Contado ' || private.money(v_counted) ||
    ' · Diferencia ' || private.money(v_counted - v_expected) || case when v_notes <> '' then ' · ' || v_notes else '' end);
  return jsonb_build_object('expected', v_expected, 'counted', v_counted, 'difference', v_counted - v_expected);
end $$;
