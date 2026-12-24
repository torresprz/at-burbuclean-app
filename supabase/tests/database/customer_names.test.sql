-- Corregir el nombre de un cliente corrige también sus órdenes, y solo las suyas.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(4);

insert into private.staff_members (id, display_name, role) values ('00000000-0000-0000-0000-0000000000a2', 'Admin nombres', 'admin');
insert into private.staff_sessions (session_id, member_id, method) values
  ('20000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a2', 'passkey');
insert into public.services (category, name, price, unit) values ('Calzado y Especiales', 'Servicio prueba nombres', 100, 'pza');

create function pg_temp.orden(p_name text, p_phone text) returns void language sql as $$
  select public.create_order(jsonb_build_object('customer_name', p_name, 'customer_phone', p_phone, 'service_type', 'mostrador',
    'items', jsonb_build_array(jsonb_build_object('service_id', (select id from public.services where name = 'Servicio prueba nombres'), 'qty', 1))));
$$;

set local request.headers = '{}';
set local role authenticated;
set local request.jwt.claims = '{"role": "authenticated", "session_id": "20000000-0000-0000-0000-0000000000a2"}';

select pg_temp.orden('Angeles nombres', '5500000901');
select pg_temp.orden('Angeles nombres', '5500000901');
select pg_temp.orden('Angeles nombres', '5500000902');

select lives_ok($$ select public.save_customer((select id from public.customers where phone = '5500000901'), 'Ángeles nombres', '5500000901', '') $$, 'el administrador corrige el nombre');
select is((select count(*)::int from public.orders where customer_phone = '5500000901' and customer_name = 'Ángeles nombres'), 2, 'sus órdenes toman el nombre corregido');
select is((select customer_name from public.orders where customer_phone = '5500000902'), 'Angeles nombres', 'las de otro cliente no cambian');
select lives_ok($$ select public.save_customer((select id from public.customers where phone = '5500000901'), 'Ángeles nombres', '5500000901', 'Sin suavizante') $$, 'editar otra cosa no falla');

select * from finish();
rollback;
