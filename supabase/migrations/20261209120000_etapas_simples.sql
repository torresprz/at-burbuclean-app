-- Etapas más simples: «lavando» y «planchando» se funden en «en_proceso».
-- Recibido → En proceso → Listo → Entregado.

create type public.order_status_v2 as enum ('recibido', 'en_proceso', 'listo', 'entregado');

-- Si una orden pasó por las dos, se conserva la de lavado (cuando empezó el proceso).
delete from public.order_status_events p
 using public.order_status_events l
 where p.order_id = l.order_id and p.status = 'planchando' and l.status = 'lavando';

alter table public.orders alter column status drop default;
alter table public.orders alter column status type public.order_status_v2
  using (case when status in ('lavando', 'planchando') then 'en_proceso' else status::text end)::public.order_status_v2;
alter table public.orders alter column status set default 'recibido';

alter table public.order_status_events alter column status type public.order_status_v2
  using (case when status in ('lavando', 'planchando') then 'en_proceso' else status::text end)::public.order_status_v2;

drop function public.set_order_status(uuid, public.order_status);
drop type public.order_status;
alter type public.order_status_v2 rename to order_status;

create function public.set_order_status(p_order_id uuid, p_status public.order_status) returns void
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
  perform private.audit('Etapa actualizada', v_folio, '→ ' || initcap(replace(p_status::text, '_', ' ')));
end $$;

revoke all on function public.set_order_status(uuid, public.order_status) from public, anon;
grant execute on function public.set_order_status(uuid, public.order_status) to authenticated;

-- Resumen de la mañana: «por terminar» ahora es recibido + en proceso.
create or replace function public.claim_daily_alerts() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_today date := private.local_today();
  v_late jsonb;
  v_pickup jsonb;
begin
  insert into private.alert_runs (day) values (v_today) on conflict do nothing;
  if not found then return null; end if;

  select coalesce(jsonb_agg(jsonb_build_object('folio', folio, 'customer_name', customer_name) order by delivery_date, folio), '[]')
    into v_late
    from public.orders
   where status in ('recibido', 'en_proceso') and delivery_date < v_today;

  with waiting as (
    select o.id, o.folio, o.customer_name,
           v_today - (e.at at time zone 'America/Mexico_City')::date as days
      from public.orders o
      join public.order_status_events e on e.order_id = o.id and e.status = 'listo'
     where o.status = 'listo'
  ), due as (
    select w.*, (select max(m) from unnest(array[7, 15, 30, 45, 60]) m where m <= w.days)::smallint as milestone
      from waiting w
  ), fresh as (
    insert into private.pickup_alerts (order_id, milestone)
    select id, milestone from due where milestone is not null
    on conflict do nothing
    returning order_id, milestone
  )
  select coalesce(jsonb_agg(jsonb_build_object('folio', d.folio, 'customer_name', d.customer_name, 'days', d.days) order by d.days desc), '[]')
    into v_pickup
    from fresh f join due d on d.id = f.order_id;

  return jsonb_build_object('late', v_late, 'pickup', v_pickup);
end $$;
