-- Errores de la app: los guarda el personal, solo el administrador los lee y hay tope por hora.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(5);

insert into private.staff_members (id, display_name, role) values
  ('00000000-0000-0000-0000-0000000000f1', 'Empleado err', 'employee'),
  ('00000000-0000-0000-0000-0000000000f2', 'Admin err', 'admin');
insert into private.staff_sessions (session_id, member_id, method) values
  ('20000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000f1', 'passkey'),
  ('20000000-0000-0000-0000-0000000000f2', '00000000-0000-0000-0000-0000000000f2', 'passkey');
set local request.headers = '{}';
set local role authenticated;
set local request.jwt.claims = '{"role": "authenticated", "session_id": "20000000-0000-0000-0000-0000000000f1"}';

select lives_ok($$ select public.log_client_error('Falló algo', 'stack', '/app/hoy', 'v1', 'ua') $$, 'el empleado registra un error');
select is((select count(*)::int from public.client_errors), 0, 'el empleado no lee los errores');
select lives_ok($$ select public.log_client_error('Repetido', '', '', '', '') from generate_series(1, 40) $$, 'muchos errores seguidos no fallan');

set local request.jwt.claims = '{"role": "authenticated", "session_id": "20000000-0000-0000-0000-0000000000f2"}';
select is((select count(*)::int from public.client_errors), 30, 'tope de 30 por persona por hora');
select is((select actor_name from public.client_errors where message = 'Falló algo'), 'Empleado err', 'guarda quién lo tuvo');

select * from finish();
rollback;
