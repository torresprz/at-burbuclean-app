-- Corte a ciegas: mientras la caja está abierta, el empleado no ve los cobros en efectivo
-- ni cuánto debe haber; así cuenta de verdad. El administrador lo ve siempre. Después del
-- corte todos ven el resultado.
create or replace function public.cash_status() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_s public.cash_sessions; v_sales numeric; v_out numeric; v_blind boolean;
begin
  if not private.is_staff() then raise exception 'No autorizado' using errcode = '42501'; end if;
  v_s := private.open_session();
  if v_s.id is null then
    select * into v_s from public.cash_sessions where business_date = private.local_today();
  end if;
  if v_s.id is null then
    return jsonb_build_object('state', 'none', 'today', private.local_today());
  end if;
  v_blind := v_s.closed_at is null and not private.is_admin();
  v_sales := coalesce(v_s.cash_sales, private.cash_sales_for(v_s.business_date));
  v_out := coalesce(v_s.cash_out, private.cash_out_for(v_s.id));
  return jsonb_build_object(
    'state', case when v_s.closed_at is not null then 'closed' else 'open' end,
    'today', private.local_today(),
    'session', to_jsonb(v_s),
    'cash_sales', case when v_blind then null else v_sales end,
    'cash_out', v_out,
    'expected', case when v_blind then null else coalesce(v_s.expected_amount, v_s.opening_amount + v_sales - v_out) end,
    'movements', coalesce((select jsonb_agg(to_jsonb(m) order by m.created_at)
                             from public.cash_movements m where m.session_id = v_s.id), '[]'::jsonb)
  );
end $$;
