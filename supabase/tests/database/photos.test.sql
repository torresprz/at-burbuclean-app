-- Fotos de las órdenes: permisos, límite de 6 y borrado al año.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(23);

insert into private.staff_members (id, display_name, role) values
  ('00000000-0000-0000-0000-0000000000f1', 'Empleado fotos', 'employee'),
  ('00000000-0000-0000-0000-0000000000f2', 'Admin fotos', 'admin');
insert into private.staff_sessions (session_id, member_id, method) values
  ('20000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000f1', 'passkey'),
  ('20000000-0000-0000-0000-0000000000f2', '00000000-0000-0000-0000-0000000000f2', 'passkey');
insert into public.services (category, name, price, unit) values ('Calzado y Especiales', 'Servicio prueba fotos', 100, 'pza');

create function pg_temp.ruta(n int) returns text language sql as $$
  select id || '/00000000-0000-0000-0000-00000000000' || n || '.jpg' from public.orders where customer_name = 'Cliente fotos'
$$;
create function pg_temp.subir(p_path text) returns void language sql as $$
  insert into storage.objects (bucket_id, name) values ('order-photos', p_path)
$$;
create function pg_temp.registrar(n int) returns void language sql as $$
  select public.add_order_photo((select id from public.orders where customer_name = 'Cliente fotos'), pg_temp.ruta(n))
$$;

select is((select public from storage.buckets where id = 'order-photos'), false, 'las fotos no son públicas');
select ok(not has_table_privilege('anon', 'public.order_photos', 'select'), 'sin sesión no se ven los registros');
select ok(not has_function_privilege('anon', 'public.add_order_photo(uuid, text)', 'execute'), 'sin sesión no se agregan');

set local request.headers = '{}';
set local role authenticated;
set local request.jwt.claims = '{"role": "authenticated", "session_id": "20000000-0000-0000-0000-0000000000f1"}';
select public.create_order(jsonb_build_object('customer_name', 'Cliente fotos',
  'items', jsonb_build_array(jsonb_build_object('service_id', (select id from public.services where name = 'Servicio prueba fotos'), 'qty', 1))));

select throws_ok($$ select pg_temp.subir('otra-carpeta/x.jpg') $$, '42501', null, 'solo se sube a la carpeta de una orden');
select throws_ok($$ select pg_temp.registrar(1) $$, '22023', null, 'no se registra una foto que no se subió');
select lives_ok($$ select pg_temp.subir(pg_temp.ruta(n)) from generate_series(1, 7) n $$, 'el empleado sube fotos');
select lives_ok($$ select pg_temp.registrar(n) from generate_series(1, 6) n $$, 'registra hasta 6');
select throws_ok($$ select pg_temp.registrar(7) $$, '22023', 'La orden ya tiene 6 fotos', 'la séptima no');
select is((select count(*)::int from public.order_photos where created_by_name = 'Empleado fotos'), 6, 'queda quién la tomó');
select throws_ok($$ select public.delete_order_photo((select id from public.order_photos limit 1)) $$, '42501', null, 'el empleado no elimina fotos');
select throws_ok($$ select * from public.expired_photo_paths() $$, '42501', null, 'el empleado no limpia las vencidas');

set local request.jwt.claims = '{"role": "authenticated"}';
select is((select count(*)::int from storage.objects where bucket_id = 'order-photos'), 0, 'sin sesión del personal no se ven los archivos');
select is((select count(*)::int from public.order_photos), 0, 'ni los registros');

-- Respaldo: sin sesión, solo con la clave temporal vigente
reset role;
insert into private.backup_tokens values
  (encode(sha256('vigente'), 'hex'), now() + interval '5 minutes'), (encode(sha256('vencida'), 'hex'), now() - interval '1 minute');
set local role anon;
set local request.jwt.claims = '{"role": "anon"}';
select is((select count(*)::int from storage.objects where bucket_id = 'order-photos'), 0, 'sin clave no se bajan fotos');
set local request.headers = '{"x-backup-token": "vencida"}';
select is((select count(*)::int from storage.objects where bucket_id = 'order-photos'), 0, 'con la clave vencida tampoco');
set local request.headers = '{"x-backup-token": "vigente"}';
select is((select count(*)::int from storage.objects where bucket_id = 'order-photos'), 7, 'el respaldo las lee con la clave vigente');
select throws_ok($$ select * from private.backup_tokens $$, '42501', null, 'las claves no se pueden consultar');
set local request.headers = '{}';
set local role authenticated;

set local request.jwt.claims = '{"role": "authenticated", "session_id": "20000000-0000-0000-0000-0000000000f2"}';
select lives_ok($$ select public.delete_order_photo((select id from public.order_photos where path = pg_temp.ruta(6))) $$, 'el administrador elimina una');
select is((select count(*)::int from public.expired_photo_paths()), 0, 'una orden vigente no tiene fotos vencidas');

reset role;
update public.orders set status = 'entregado' where customer_name = 'Cliente fotos';
insert into public.order_status_events (order_id, status, at)
select id, 'entregado', now() - interval '364 days' from public.orders where customer_name = 'Cliente fotos';
set local role authenticated;
select is((select count(*)::int from public.expired_photo_paths()), 0, 'antes del año se conservan');

reset role;
update public.order_status_events set at = now() - interval '366 days'
 where status = 'entregado' and order_id = (select id from public.orders where customer_name = 'Cliente fotos');
set local role authenticated;
select is((select count(*)::int from public.expired_photo_paths()), 5, 'al año de la entrega vencen');
select is(public.forget_expired_photos(), 0, 'no olvida las que aún tienen archivo');

reset role;
set local storage.allow_delete_query = 'true';
delete from storage.objects where bucket_id = 'order-photos';
set local role authenticated;
select is(public.forget_expired_photos(), 5, 'olvida las que ya no tienen archivo');

select * from finish();
rollback;
