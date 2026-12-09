-- Avisos push: cada mañana se manda a todo el personal un resumen con las órdenes atrasadas
-- y la ropa que lleva 7, 15, 30, 45 o 60 días lista sin que el cliente pase por ella.

-- Celulares que aceptaron notificaciones (una fila por navegador).
create table public.push_subscriptions (
  endpoint   text primary key check (endpoint ~ '^https://' and char_length(endpoint) <= 1000),
  member_id  uuid not null references private.staff_members (id) on delete cascade,
  p256dh     text not null check (char_length(p256dh) between 20 and 200),
  auth       text not null check (char_length(auth) between 8 and 100),
  created_at timestamptz not null default now()
);
create index push_subscriptions_member_idx on public.push_subscriptions (member_id);
-- Solo la Edge Function (service role) la lee; el personal la usa a través de las funciones de abajo.
alter table public.push_subscriptions enable row level security;
revoke all on public.push_subscriptions from anon, authenticated;

-- Días ya avisados: el resumen sale una sola vez al día aunque llamen a la función varias veces.
create table private.alert_runs (
  day     date primary key,
  sent_at timestamptz not null default now()
);

-- Qué aviso de «sin recoger» ya salió para cada orden (7, 15, 30, 45, 60).
create table private.pickup_alerts (
  order_id  uuid not null references public.orders (id) on delete cascade,
  milestone smallint not null check (milestone in (7, 15, 30, 45, 60)),
  at        timestamptz not null default now(),
  primary key (order_id, milestone)
);

create function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_member uuid := private.current_member_id();
begin
  if v_member is null then raise exception 'No autorizado' using errcode = '42501'; end if;
  insert into public.push_subscriptions (endpoint, member_id, p256dh, auth)
  values (p_endpoint, v_member, p_p256dh, p_auth)
  on conflict (endpoint) do update set member_id = excluded.member_id, p256dh = excluded.p256dh, auth = excluded.auth;
end $$;

create function public.delete_push_subscription(p_endpoint text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_staff() then raise exception 'No autorizado' using errcode = '42501'; end if;
  delete from public.push_subscriptions where endpoint = p_endpoint;
end $$;

revoke all on function public.save_push_subscription(text, text, text), public.delete_push_subscription(text) from public, anon;
grant execute on function public.save_push_subscription(text, text, text), public.delete_push_subscription(text) to authenticated;

-- Reclama el resumen del día y devuelve qué avisar. Si ya se reclamó hoy, devuelve null.
--   late:   órdenes por lavar/planchar cuya entrega ya pasó
--   pickup: órdenes listas que alcanzaron un aviso de días sin recoger que aún no salía
create function public.claim_daily_alerts() returns jsonb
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
   where status in ('recibido', 'lavando', 'planchando') and delivery_date < v_today;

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

revoke all on function public.claim_daily_alerts() from public, anon, authenticated;
grant execute on function public.claim_daily_alerts() to service_role;
