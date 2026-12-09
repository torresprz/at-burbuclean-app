-- Avisos push: el personal registra su celular y el resumen diario sale una vez con lo correcto.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(12);

insert into private.staff_members (id, display_name, role) values
  ('00000000-0000-0000-0000-0000000000a1', 'Empleado push', 'employee');
insert into private.staff_sessions (session_id, member_id, method) values
  ('20000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1', 'passkey');

-- Órdenes de prueba: una atrasada, una lista hace 16 días, una lista hace 3 días.
insert into public.orders (id, folio, code, customer_name, subtotal, total, status, delivery_date) values
  ('30000000-0000-0000-0000-0000000000a1', 990001, 'ABCD', 'Atrasada', 100, 100, 'en_proceso', private.local_today() - 2),
  ('30000000-0000-0000-0000-0000000000a2', 990002, 'ABCE', 'Lista vieja', 100, 100, 'listo', private.local_today() - 20),
  ('30000000-0000-0000-0000-0000000000a3', 990003, 'ABCF', 'Lista nueva', 100, 100, 'listo', private.local_today());
insert into public.order_status_events (order_id, status, at) values
  ('30000000-0000-0000-0000-0000000000a2', 'listo', now() - interval '16 days'),
  ('30000000-0000-0000-0000-0000000000a3', 'listo', now() - interval '3 days');

set local request.headers = '{}';
set local role authenticated;
set local request.jwt.claims = '{"role": "authenticated", "session_id": "20000000-0000-0000-0000-0000000000a1"}';

select lives_ok($$ select public.save_push_subscription('https://push.example.com/a', repeat('k', 40), repeat('s', 16)) $$, 'el empleado registra su celular');
select lives_ok($$ select public.save_push_subscription('https://push.example.com/a', repeat('n', 40), repeat('s', 16)) $$, 'registrarlo otra vez no falla');
select throws_ok($$ select count(*) from public.push_subscriptions $$, '42501', null, 'el personal no lee las suscripciones');
select throws_ok($$ select public.claim_daily_alerts() $$, '42501', null, 'el personal no puede disparar el resumen');

reset role;
select is((select p256dh from public.push_subscriptions where endpoint = 'https://push.example.com/a'), repeat('n', 40), 'guarda las llaves más recientes');

delete from private.alert_runs where day = private.local_today();
create temp table runs (n int, result jsonb);
grant all on runs to service_role;
set local role service_role;
insert into runs values (1, public.claim_daily_alerts());
insert into runs values (2, public.claim_daily_alerts());
select is((select count(*)::int from public.push_subscriptions where endpoint = 'https://push.example.com/a'), 1, 'la Edge Function lee los celulares registrados');
reset role;

select ok((select result -> 'late' @> '[{"folio": 990001}]' from runs where n = 1), 'avisa la orden atrasada');
select ok((select result -> 'pickup' @> '[{"folio": 990002, "days": 16}]' from runs where n = 1), 'avisa la que lleva 16 días sin recoger');
select ok((select not (result -> 'pickup' @> '[{"folio": 990003}]') from runs where n = 1), 'no avisa la que lleva 3 días');
select is((select milestone from private.pickup_alerts where order_id = '30000000-0000-0000-0000-0000000000a2'), 15::smallint, 'marca el aviso de 15 días');
select is((select result from runs where n = 2), null, 'el resumen sale una sola vez al día');
select is((select schedule from cron.job where jobname = 'daily-alerts'), '0 15 * * *', 'el resumen está programado a las 9:00 (CDMX)');
select * from finish();
rollback;
