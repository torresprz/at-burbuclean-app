-- Registro de pagos: estado derivado, métodos, anulación, cancelación y resumen.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(16);

insert into private.staff_members (id, display_name, role) values
  ('00000000-0000-0000-0000-0000000000e1', 'Empleado pagos', 'employee'),
  ('00000000-0000-0000-0000-0000000000a1', 'Admin pagos', 'admin');
insert into private.staff_sessions (session_id, member_id, method) values
  ('20000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000e1', 'passkey'),
  ('20000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1', 'passkey');

create temp table t (k text primary key, v jsonb);
grant all on t to authenticated;
-- Servicio de prueba con precio conocido: 2 piezas = $300.
insert into public.services (category, name, price, unit) values ('Calzado y Especiales', 'Servicio prueba pagos', 150, 'pza');
insert into t select 'svc', to_jsonb(id) from public.services where name = 'Servicio prueba pagos';
set local request.headers = '{}';

set local role authenticated;
set local request.jwt.claims = '{"role": "authenticated", "session_id": "20000000-0000-0000-0000-0000000000e1"}';

select throws_ok($$ select public.create_order(jsonb_build_object('customer_name', 'Sin método', 'payment_status', 'pagado',
                      'items', jsonb_build_array(jsonb_build_object('service_id', (select v #>> '{}' from t where k = 'svc'), 'qty', 2)))) $$,
                 '22023', 'Elige el método de pago', 'pagar al crear exige método');

insert into t select 'order', public.create_order(jsonb_build_object('customer_name', 'Cliente pagos',
  'payment_status', 'anticipo', 'advance_paid', 100, 'payment_method', 'efectivo',
  'items', jsonb_build_array(jsonb_build_object('service_id', (select v #>> '{}' from t where k = 'svc'), 'qty', 2))));
create temp view o as select * from public.orders where id = (select (v ->> 'id')::uuid from t where k = 'order');
grant select on o to authenticated;

select is((select payment_status::text || ' ' || advance_paid from o), 'anticipo 100.00', 'el anticipo inicial queda registrado');
select is((select method::text from public.order_payments where order_id = (select id from o)), 'efectivo', 'el pago inicial guarda su método');
select throws_ok($$ select public.add_order_payment((select id from o), 250, 'tarjeta') $$, '22023', null, 'no se acepta un pago mayor al saldo');
select throws_ok($$ select public.add_order_payment((select id from o), 50, null) $$, '22023', null, 'registrar un pago exige método');
select throws_ok($$ select public.set_order_status((select id from o), 'entregado') $$, '22023', 'Primero cobra el saldo de $200.00', 'con saldo no se entrega');
select lives_ok($$ select public.set_order_status((select id from o), 'listo') $$, 'con saldo sí avanza a listo');
select lives_ok($$ select public.add_order_payment((select id from o), 200, 'tarjeta') $$, 'el empleado registra el resto con tarjeta');
select is((select payment_status::text || ' ' || advance_paid from o), 'pagado 300.00', 'al cubrir el total la orden queda pagada');
select lives_ok($$ select public.set_order_status((select id from o), 'entregado') $$, 'ya pagada, se entrega');
select throws_ok($$ select public.void_order_payment((select id from public.order_payments where method = 'tarjeta' and order_id = (select id from o))) $$,
                 '42501', null, 'el empleado no puede anular pagos');
select throws_ok($$ select public.sales_summary(null, null) $$, '42501', null, 'el empleado no ve el resumen');

set local request.jwt.claims = '{"role": "authenticated", "session_id": "20000000-0000-0000-0000-0000000000a1"}';
select throws_ok($$ select public.cancel_order((select id from o), '') $$, '22023', null, 'no se cancela una orden con pagos vigentes');
select lives_ok($$ select public.void_order_payment((select id from public.order_payments where method = 'tarjeta' and order_id = (select id from o))) $$,
                'el administrador anula el pago con tarjeta');
select is((select payment_status::text || ' ' || advance_paid from o), 'anticipo 100.00', 'al anular, el saldo vuelve a quedar pendiente');
select is((select public.sales_summary(now() - interval '1 minute', null) -> 'by_method'),
          '{"efectivo": 100.00, "tarjeta": 0, "transferencia": 0, "sin_metodo": 0}'::jsonb,
          'el resumen separa lo cobrado por método y excluye pagos anulados');

select * from finish();
rollback;
