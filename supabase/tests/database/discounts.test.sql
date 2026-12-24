-- Descuento a mano: todo el personal, en pesos o porcentaje, sobre los servicios.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(22);

insert into private.staff_members (id, display_name, role) values
  ('00000000-0000-0000-0000-0000000000e1', 'Empleado descuentos', 'employee'),
  ('00000000-0000-0000-0000-0000000000a1', 'Admin descuentos', 'admin');
insert into private.staff_sessions (session_id, member_id, method) values
  ('20000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000e1', 'passkey'),
  ('20000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1', 'passkey');
insert into public.services (category, name, price, unit) values ('Calzado y Especiales', 'Servicio prueba descuentos', 150, 'pza');

-- Orden a domicilio de 2 piezas ($300) con envío de $30; devuelve "porcentaje descuento total".
create function pg_temp.orden(p_extra jsonb) returns text language plpgsql as $$
declare v jsonb;
begin
  v := public.create_order(jsonb_build_object('customer_name', 'Cliente descuentos', 'service_type', 'domicilio', 'delivery_fee', 30,
    'items', jsonb_build_array(jsonb_build_object('service_id', (select id from public.services where name = 'Servicio prueba descuentos'), 'qty', 2))) || p_extra);
  return (select discount_pct || ' ' || discount_amount || ' ' || total from public.orders where id = (v ->> 'id')::uuid);
end $$;

-- Descuento sobre la orden ya creada; devuelve "porcentaje descuento total estado".
create function pg_temp.al_cobrar(p_type text, p_value numeric) returns text language sql as $$
  select concat_ws(' ', v ->> 'discount_pct', v ->> 'discount_amount', v ->> 'total', v ->> 'payment_status')
    from (select public.set_order_discount((select id from public.orders where customer_name = 'Cliente al cobrar'), p_type, p_value) v) x
$$;

set local request.headers = '{}';
set local role authenticated;

set local request.jwt.claims = '{"role": "authenticated", "session_id": "20000000-0000-0000-0000-0000000000e1"}';
select is(pg_temp.orden('{}'), '0 0.00 330.00', 'sin capturarlo no hay descuento');
select is(pg_temp.orden('{"discount_type": "pesos", "discount_value": 0}'), '0 0.00 330.00', 'el empleado crea órdenes sin descuento');
select is(pg_temp.orden('{"discount_key": "loyalty5"}'), '0 0.00 330.00', 'los descuentos por visita ya no existen');
select is(pg_temp.orden('{"discount_type": "pesos", "discount_value": 10}'), '0 10.00 320.00', 'el empleado puede descontar');

set local request.jwt.claims = '{"role": "authenticated", "session_id": "20000000-0000-0000-0000-0000000000a1"}';
select is(pg_temp.orden('{"discount_type": "pesos", "discount_value": 50.5}'), '0 50.50 279.50', 'descuento en pesos');
select is(pg_temp.orden('{"discount_type": "porcentaje", "discount_value": 10}'), '10 30.00 300.00', 'el porcentaje no toca el envío');
select is(pg_temp.orden('{"discount_type": "porcentaje", "discount_value": 100}'), '100 300.00 30.00', 'descuento del 100 %');
select throws_ok($$ select pg_temp.orden('{"discount_type": "pesos", "discount_value": 300.01}') $$, '22023', null, 'no se descuenta más que los servicios');
select throws_ok($$ select pg_temp.orden('{"discount_type": "pesos", "discount_value": -5}') $$, '22023', null, 'no se aceptan descuentos negativos');
select throws_ok($$ select pg_temp.orden('{"discount_type": "porcentaje", "discount_value": 101}') $$, '22023', null, 'el porcentaje no pasa de 100');
select throws_ok($$ select pg_temp.orden('{"discount_type": "otro", "discount_value": 5}') $$, '22023', null, 'tipo de descuento desconocido');
select ok(exists (select 1 from public.audit_log where action = 'Orden creada' and detail like '%descuento $30.00 (10%)%'), 'la bitácora registra el descuento');

-- Descuento en una orden ya creada: $300 de servicios + $30 de envío, con $200 pagados.
set local request.jwt.claims = '{"role": "authenticated", "session_id": "20000000-0000-0000-0000-0000000000e1"}';
select public.create_order(jsonb_build_object('customer_name', 'Cliente al cobrar', 'service_type', 'domicilio', 'delivery_fee', 30,
  'payment_status', 'anticipo', 'advance_paid', 200, 'payment_method', 'efectivo',
  'items', jsonb_build_array(jsonb_build_object('service_id', (select id from public.services where name = 'Servicio prueba descuentos'), 'qty', 2))));
select is(pg_temp.al_cobrar('porcentaje', 10), '10 30.00 300.00 anticipo', 'el empleado descuenta al cobrar, sin tocar el envío');
select is(pg_temp.al_cobrar('pesos', 50), '0 50.00 280.00 anticipo', 'el descuento nuevo sustituye al anterior');
select throws_ok($$ select pg_temp.al_cobrar('pesos', 130.01) $$, '22023', null, 'el total no baja de lo ya pagado');
select throws_ok($$ select pg_temp.al_cobrar('pesos', -5) $$, '22023', null, 'al cobrar tampoco hay descuentos negativos');
select throws_ok($$ select pg_temp.al_cobrar('porcentaje', 10.5) $$, '22023', null, 'al cobrar el porcentaje es entero');
select throws_ok($$ select pg_temp.al_cobrar(null, 5) $$, '22023', null, 'al cobrar exige el tipo de descuento');
select is(pg_temp.al_cobrar('pesos', 130), '0 130.00 200.00 pagado', 'si el descuento cubre el saldo, la orden queda pagada');
select is(pg_temp.al_cobrar('pesos', 0), '0 0.00 330.00 anticipo', 'quitarlo devuelve el saldo');
select ok(exists (select 1 from public.order_payments p join public.orders o on o.id = p.order_id
                   where o.customer_name = 'Cliente al cobrar' and p.amount = 200 and p.voided_at is null), 'el pago registrado no cambia');
set local request.jwt.claims = '{"role": "authenticated"}';
select throws_ok($$ select public.set_order_discount(gen_random_uuid(), 'pesos', 5) $$, '42501', null, 'sin sesión del personal no se descuenta');

select * from finish();
rollback;
