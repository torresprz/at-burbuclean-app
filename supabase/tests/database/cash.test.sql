-- Caja: apertura con fondo, gastos/retiros, corte y permisos.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(18);

insert into private.staff_members (id, display_name, role) values
  ('00000000-0000-0000-0000-0000000000c1', 'Empleado caja', 'employee'),
  ('00000000-0000-0000-0000-0000000000c2', 'Admin caja', 'admin');
insert into private.staff_sessions (session_id, member_id, method) values
  ('20000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000c1', 'passkey'),
  ('20000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-0000000000c2', 'passkey');
insert into public.services (category, name, price, unit) values ('Calzado y Especiales', 'Servicio prueba caja', 100, 'pza');
create temp table t (k text primary key, v jsonb);
grant all on t to authenticated;
insert into t select 'svc', to_jsonb(id) from public.services where name = 'Servicio prueba caja';
set local request.headers = '{}';

set local role authenticated;
set local request.jwt.claims = '{"role": "authenticated", "session_id": "20000000-0000-0000-0000-0000000000c1"}';

select is((select public.cash_status() ->> 'state'), 'none', 'sin caja abierta al empezar');
select throws_ok($$ select public.add_cash_movement('gasto', 50, 'Jabón') $$, '22023', 'Primero abre la caja', 'no se anotan salidas sin abrir');
select throws_ok($$ select public.open_cash(null) $$, '22023', null, 'abrir exige el fondo');
select lives_ok($$ select public.open_cash(500) $$, 'el empleado abre la caja con $500');
select throws_ok($$ select public.open_cash(100) $$, '22023', null, 'no se abre dos veces');

-- Cobros del día: $300 en efectivo y $200 con tarjeta (la tarjeta no entra a la caja).
select public.create_order(jsonb_build_object('customer_name', 'Cliente caja', 'payment_status', 'pagado', 'payment_method', 'efectivo',
  'items', jsonb_build_array(jsonb_build_object('service_id', (select v #>> '{}' from t where k = 'svc'), 'qty', 3))));
select public.create_order(jsonb_build_object('customer_name', 'Cliente tarjeta', 'payment_status', 'pagado', 'payment_method', 'tarjeta',
  'items', jsonb_build_array(jsonb_build_object('service_id', (select v #>> '{}' from t where k = 'svc'), 'qty', 2))));

select throws_ok($$ select public.add_cash_movement('gasto', 80, '  ') $$, '22023', 'Escribe el motivo', 'la salida exige motivo');
select lives_ok($$ select public.add_cash_movement('gasto', 80, 'Jabón') $$, 'anota un gasto');
select lives_ok($$ select public.add_cash_movement('retiro', 200, 'Depósito al banco') $$, 'anota un retiro');
select is((select public.cash_status() ->> 'expected'), null::text, 'corte a ciegas: el empleado no ve el esperado con la caja abierta');
select is((select public.cash_status() ->> 'cash_sales'), null::text, 'corte a ciegas: el empleado no ve los cobros en efectivo');
select throws_ok($$ select public.void_cash_movement((select id from public.cash_movements where reason = 'Jabón')) $$,
                 '42501', null, 'el empleado no anula movimientos');

set local request.jwt.claims = '{"role": "authenticated", "session_id": "20000000-0000-0000-0000-0000000000c2"}';
select is((select public.cash_status() ->> 'expected'), null::text, 'corte a ciegas: tampoco el admin ve el esperado con la caja abierta');
select lives_ok($$ select public.void_cash_movement((select id from public.cash_movements where reason = 'Jabón')) $$, 'el admin anula el gasto');
select is((select (public.cash_status() ->> 'cash_out')::numeric), 200.00::numeric, 'al anular, el gasto ya no se resta');

set local request.jwt.claims = '{"role": "authenticated", "session_id": "20000000-0000-0000-0000-0000000000c1"}';
select throws_ok($$ select public.close_cash(590, ' ') $$, '22023', 'La caja no cuadra. Cuenta otra vez o escribe el motivo.', 'si no cuadra, el corte exige motivo sin decir cuánto');
select is(public.close_cash(590, 'Faltó cambio'), '{"expected": 600.00, "counted": 590.00, "difference": -10.00}'::jsonb,
          'el corte guarda esperado, contado y diferencia');
select is((select public.cash_status() ->> 'state'), 'closed', 'después del corte la caja de hoy queda cerrada');
select is((select (public.cash_status() ->> 'expected')::numeric), 600.00::numeric, 'después del corte el empleado ya ve el esperado');

select * from finish();
rollback;
