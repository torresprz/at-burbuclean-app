-- Una orden con saldo no se puede marcar como entregada: primero se cobra. Lo demás es igual.
create or replace function public.set_order_status(p_order_id uuid, p_status public.order_status) returns void
language plpgsql security definer set search_path = '' as $$
declare v_o public.orders; v_folio integer;
begin
  if not private.is_staff() then raise exception 'No autorizado' using errcode = '42501'; end if;
  select * into v_o from public.orders where id = p_order_id for update;
  if v_o.cancelled_at is not null then
    raise exception 'La orden está cancelada' using errcode = '22023';
  end if;
  if p_status = 'entregado' and v_o.status <> 'entregado' and v_o.total > v_o.advance_paid then
    raise exception 'Primero cobra el saldo de %', private.money(v_o.total - v_o.advance_paid) using errcode = '22023';
  end if;
  update public.orders set status = p_status where id = p_order_id and status <> p_status returning folio into v_folio;
  if v_folio is null then return; end if;
  insert into public.order_status_events (order_id, status) values (p_order_id, p_status)
    on conflict (order_id, status) do update set at = now();
  perform private.audit('Etapa actualizada', v_folio, '→ ' || initcap(replace(p_status::text, '_', ' ')));
end $$;
