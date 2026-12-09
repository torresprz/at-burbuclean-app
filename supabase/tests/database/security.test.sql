-- Pruebas de seguridad y reglas de negocio (pgTAP). Corren con `npx supabase test db`.
-- Simulan sesiones del personal: una fila en private.staff_sessions + el claim session_id del JWT.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(17);

-- ---------------------------------------------------------------------------
-- Datos de prueba (como postgres)
-- ---------------------------------------------------------------------------
insert into private.staff_members (id, display_name, role) values
  ('00000000-0000-0000-0000-00000000000e', 'Empleado prueba', 'employee'),
  ('00000000-0000-0000-0000-00000000000a', 'Admin prueba', 'admin');
insert into private.staff_sessions (session_id, member_id, method) values
  ('10000000-0000-0000-0000-00000000000e', '00000000-0000-0000-0000-00000000000e', 'passkey'),
  ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000a', 'passkey');

create temp table t (k text primary key, v jsonb);
grant all on t to anon, authenticated;
insert into t select 'svc', to_jsonb(s) from public.services s where s.unit = 'pza' and s.price > 0 order by s.sort_order limit 1;

set local request.headers = '{"x-forwarded-for": "203.0.113.7"}';

-- ---------------------------------------------------------------------------
-- Anónimo
-- ---------------------------------------------------------------------------
set local role anon;
set local request.jwt.claims = '{"role": "anon"}';

select throws_ok($$ select * from public.orders $$, '42501', null, 'anon no puede leer pedidos');
select throws_ok($$ select * from public.customers $$, '42501', null, 'anon no puede leer clientes');
select throws_ok($$ select public.create_order('{}'::jsonb) $$, '42501', null, 'anon no puede crear pedidos');
select is(public.track_order(999999, 'ZZZZZZ'), null, 'track_order con clave incorrecta regresa null');

-- ---------------------------------------------------------------------------
-- Empleado
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"role": "authenticated", "session_id": "10000000-0000-0000-0000-00000000000e"}';

-- El cliente manda un total falso: el servidor lo ignora y calcula con el catálogo.
insert into t select 'order', public.create_order(jsonb_build_object(
  'customer_name', 'Cliente prueba', 'customer_phone', '5512345678', 'total', 1, 'subtotal', 1,
  'items', jsonb_build_array(jsonb_build_object('service_id', (select v ->> 'id' from t where k = 'svc'), 'qty', 2, 'unit_price', 0.01))));

select is((select total from public.orders where id = (select (v ->> 'id')::uuid from t where k = 'order')),
          round((select (v ->> 'price')::numeric * 2 from t where k = 'svc'), 2),
          'create_order calcula el total en el servidor (ignora precios del cliente)');
select matches((select v ->> 'code' from t where k = 'order'), '^[A-HJ-NP-Z2-9]{6}$', 'la clave nueva tiene 6 caracteres');
select is((select created_by_name from public.orders where id = (select (v ->> 'id')::uuid from t where k = 'order')),
          'Empleado prueba', 'el pedido registra quién lo creó desde la sesión');
select is((select count(*)::int from public.audit_log), 0, 'el empleado no ve la bitácora');
with u as (update public.settings set business_name = 'hackeado' returning 1)
insert into t select 'settings_upd', to_jsonb(count(*)) from u;
select is((select v::int from t where k = 'settings_upd'), 0, 'el empleado no puede cambiar los ajustes');
select throws_ok($$ select public.cancel_order((select (v ->> 'id')::uuid from t where k = 'order'), '') $$,
                 '42501', null, 'el empleado no puede cancelar pedidos');
select throws_ok($$ select public.svc_member('00000000-0000-0000-0000-00000000000e') $$,
                 '42501', null, 'las RPC svc_* (solo Edge Function) están cerradas al personal');

-- ---------------------------------------------------------------------------
-- Administrador: cancelar
-- ---------------------------------------------------------------------------
set local request.jwt.claims = '{"role": "authenticated", "session_id": "10000000-0000-0000-0000-00000000000a"}';

select lives_ok($$ select public.cancel_order((select (v ->> 'id')::uuid from t where k = 'order'), 'Prueba') $$,
                'el administrador puede cancelar');
select throws_ok($$ select public.set_order_status((select (v ->> 'id')::uuid from t where k = 'order'), 'en_proceso') $$,
                 '22023', null, 'un pedido cancelado no cambia de etapa');

set local role anon;
set local request.jwt.claims = '{"role": "anon"}';
select is((public.track_order((select (v ->> 'folio')::int from t where k = 'order'), (select v ->> 'code' from t where k = 'order')) ->> 'cancelled'),
          'true', 'el rastreo indica que la nota fue cancelada');

-- ---------------------------------------------------------------------------
-- Sesión revocada
-- ---------------------------------------------------------------------------
reset role;
update private.staff_sessions set revoked_at = now() where session_id = '10000000-0000-0000-0000-00000000000e';
set local role authenticated;
set local request.jwt.claims = '{"role": "authenticated", "session_id": "10000000-0000-0000-0000-00000000000e"}';

select is((select count(*)::int from public.orders), 0, 'una sesión revocada no ve pedidos');
select throws_ok($$ select public.create_order('{"customer_name": "x"}'::jsonb) $$, '42501', null, 'una sesión revocada no crea pedidos');

-- ---------------------------------------------------------------------------
-- Límite de intentos por folio (aunque cambie la IP)
-- ---------------------------------------------------------------------------
set local role anon;
set local request.jwt.claims = '{"role": "anon"}';
do $$ begin
  for i in 1..10 loop
    perform set_config('request.headers', json_build_object('x-forwarded-for', '198.51.100.' || i)::text, true);
    perform public.track_order(424242, 'ZZZZZZ');
  end loop;
end $$;
set local request.headers = '{"x-forwarded-for": "192.0.2.99"}';
select throws_ok($$ select public.track_order(424242, 'ZZZZZZ') $$, 'P0429', null, 'el folio se bloquea tras 10 fallos aunque roten las IPs');

select * from finish();
rollback;
