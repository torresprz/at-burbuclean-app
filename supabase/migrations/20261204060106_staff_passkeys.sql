-- =============================================================================
-- Acceso de personal con passkeys (WebAuthn) y cuentas por persona
--
--   * Cada persona (staff_members) tiene su rol: owner | admin | employee.
--   * Se entra con passkey (Face ID / código del iPhone) desde un dispositivo
--     vinculado con un QR de un solo uso que solo el Propietario genera.
--   * El rol NO se toma del JWT: cada sesión de Supabase Auth queda registrada en
--     private.staff_sessions y el rol se lee de la BD. Revocar un dispositivo o
--     desactivar a una persona corta su acceso al instante.
--   * El PIN compartido queda como acceso temporal hasta que el Propietario lo
--     desactive (solo puede hacerlo desde una sesión iniciada con passkey).
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Tablas privadas
-- -----------------------------------------------------------------------------
create table private.staff_members (
  id            uuid primary key default gen_random_uuid(),
  display_name  text not null check (char_length(trim(display_name)) between 1 and 60),
  role          public.staff_role not null,
  active        boolean not null default true,
  auth_user_id  uuid unique,
  created_at    timestamptz not null default now()
);

create table private.passkeys (
  id            text primary key,                  -- credential id (base64url)
  member_id     uuid not null references private.staff_members (id) on delete cascade,
  public_key    text not null,                     -- COSE public key (base64url)
  counter       bigint not null default 0,
  transports    text[] not null default '{}',
  label         text not null default '' check (char_length(label) <= 60),
  created_at    timestamptz not null default now(),
  last_used_at  timestamptz,
  revoked_at    timestamptz
);
create index passkeys_member_idx on private.passkeys (member_id);

create table private.enrollments (
  id          uuid primary key default gen_random_uuid(),
  member_id   uuid not null references private.staff_members (id) on delete cascade,
  token_hash  text not null unique,                -- sha256 del token del QR
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null,
  used_at     timestamptz
);

create table private.webauthn_challenges (
  id             uuid primary key default gen_random_uuid(),
  purpose        text not null check (purpose in ('login', 'enroll')),
  challenge      text not null,
  enrollment_id  uuid references private.enrollments (id) on delete cascade,
  expires_at     timestamptz not null default now() + interval '5 minutes',
  used_at        timestamptz
);

create table private.staff_sessions (
  session_id  uuid primary key,                    -- claim session_id del JWT
  member_id   uuid not null references private.staff_members (id) on delete cascade,
  passkey_id  text references private.passkeys (id) on delete set null,
  method      text not null check (method in ('passkey', 'pin', 'recovery')),
  created_at  timestamptz not null default now(),
  revoked_at  timestamptz
);
create index staff_sessions_passkey_idx on private.staff_sessions (passkey_id);
create index staff_sessions_member_idx on private.staff_sessions (member_id);

create table private.recovery_codes (
  id         bigint generated always as identity primary key,
  member_id  uuid not null references private.staff_members (id) on delete cascade,
  code_hash  text not null,
  created_at timestamptz not null default now(),
  used_at    timestamptz
);

alter table private.auth_attempts drop constraint auth_attempts_kind_check;
alter table private.auth_attempts add constraint auth_attempts_kind_check
  check (kind in ('pin', 'track', 'passkey', 'enroll', 'recovery'));

alter table public.settings add column pin_login_enabled boolean not null default true;
alter table public.audit_log add column actor_name text not null default '';

-- Personas iniciales. El PIN de administrador actual entra como Propietario.
insert into private.staff_members (display_name, role) values
  ('Propietario', 'owner'),
  ('Empleado', 'employee');

-- -----------------------------------------------------------------------------
-- Identidad y rol de la sesión actual (leídos de la BD, no del JWT)
-- -----------------------------------------------------------------------------
create function private.session_id() returns uuid
language sql stable set search_path = '' as $$
  select nullif(auth.jwt() ->> 'session_id', '')::uuid
$$;

create function private.current_member_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select m.id
  from private.staff_sessions s
  join private.staff_members m on m.id = s.member_id
  where s.session_id = private.session_id() and s.revoked_at is null and m.active
$$;

create or replace function private.jwt_role() returns public.staff_role
language sql stable security definer set search_path = '' as $$
  select m.role
  from private.staff_sessions s
  join private.staff_members m on m.id = s.member_id
  where s.session_id = private.session_id() and s.revoked_at is null and m.active
$$;

create or replace function private.is_admin() returns boolean
language sql stable set search_path = '' as $$ select coalesce(private.jwt_role() in ('admin', 'owner'), false) $$;

create function private.is_owner() returns boolean
language sql stable set search_path = '' as $$ select coalesce(private.jwt_role() = 'owner', false) $$;

create function private.session_method() returns text
language sql stable security definer set search_path = '' as $$
  select method from private.staff_sessions where session_id = private.session_id() and revoked_at is null
$$;

create or replace function private.audit(p_action text, p_folio integer, p_detail text) returns void
language sql security definer set search_path = '' as $$
  insert into public.audit_log (actor, actor_name, action, folio, detail)
  values (private.jwt_role(),
          coalesce((select display_name from private.staff_members where id = private.current_member_id()), ''),
          p_action, p_folio, coalesce(p_detail, ''))
$$;

create function private.audit_as(p_member_id uuid, p_action text, p_detail text) returns void
language sql security definer set search_path = '' as $$
  insert into public.audit_log (actor, actor_name, action, detail)
  select role, display_name, p_action, coalesce(p_detail, '') from private.staff_members where id = p_member_id
$$;

create function private.rate_locked(p_kind text, p_ip text, p_per_ip integer, p_global integer) returns boolean
language sql stable set search_path = '' as $$
  select (select count(*) from private.auth_attempts
            where kind = p_kind and ip = p_ip and not success and at > now() - interval '15 minutes') >= p_per_ip
      or (select count(*) from private.auth_attempts
            where kind = p_kind and not success and at > now() - interval '15 minutes') >= p_global
$$;

-- -----------------------------------------------------------------------------
-- RPC de servicio (solo las invoca la Edge Function staff-auth con service_role)
-- -----------------------------------------------------------------------------
create function public.svc_rate_check(p_kind text, p_ip text) returns boolean
language sql security definer set search_path = '' as $$
  select private.rate_locked(p_kind, p_ip, 10, 50)
$$;

create function public.svc_rate_record(p_kind text, p_ip text, p_success boolean) returns void
language sql security definer set search_path = '' as $$
  insert into private.auth_attempts (kind, ip, success) values (p_kind, p_ip, p_success)
$$;

create function public.svc_challenge_put(p_purpose text, p_challenge text, p_enrollment_id uuid) returns uuid
language sql security definer set search_path = '' as $$
  delete from private.webauthn_challenges where expires_at < now() - interval '1 hour';
  insert into private.webauthn_challenges (purpose, challenge, enrollment_id)
  values (p_purpose, p_challenge, p_enrollment_id) returning id
$$;

-- Consume el reto (un solo uso, vigente) y regresa su contenido.
create function public.svc_challenge_take(p_id uuid, p_purpose text) returns jsonb
language sql security definer set search_path = '' as $$
  update private.webauthn_challenges set used_at = now()
  where id = p_id and purpose = p_purpose and used_at is null and expires_at > now()
  returning jsonb_build_object('challenge', challenge, 'enrollment_id', enrollment_id)
$$;

create function public.svc_enrollment_lookup(p_token text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'enrollment_id', e.id, 'member_id', m.id, 'display_name', m.display_name, 'role', m.role,
    'credential_ids', coalesce((select jsonb_agg(p.id) from private.passkeys p where p.member_id = m.id and p.revoked_at is null), '[]'::jsonb))
  from private.enrollments e
  join private.staff_members m on m.id = e.member_id
  where e.token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex')
    and e.used_at is null and e.expires_at > now() and m.active
$$;

create function public.svc_enrollment_complete(p_enrollment_id uuid, p_credential_id text, p_public_key text,
                                               p_counter bigint, p_transports text[], p_label text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_member uuid;
begin
  update private.enrollments set used_at = now()
  where id = p_enrollment_id and used_at is null and expires_at > now()
  returning member_id into v_member;
  if v_member is null then raise exception 'El código de vinculación ya se usó o venció' using errcode = '22023'; end if;

  insert into private.passkeys (id, member_id, public_key, counter, transports, label)
  values (p_credential_id, v_member, p_public_key, p_counter, coalesce(p_transports, '{}'), left(coalesce(p_label, ''), 60));
  perform private.audit_as(v_member, 'Dispositivo vinculado', left(coalesce(p_label, ''), 60));
  return v_member;
end $$;

create function public.svc_passkey_lookup(p_credential_id text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('member_id', p.member_id, 'public_key', p.public_key,
                            'counter', p.counter, 'transports', to_jsonb(p.transports))
  from private.passkeys p
  join private.staff_members m on m.id = p.member_id
  where p.id = p_credential_id and p.revoked_at is null and m.active
$$;

create function public.svc_passkey_touch(p_credential_id text, p_counter bigint) returns void
language sql security definer set search_path = '' as $$
  update private.passkeys set counter = greatest(counter, p_counter), last_used_at = now() where id = p_credential_id
$$;

create function public.svc_member(p_member_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', id, 'display_name', display_name, 'role', role, 'auth_user_id', auth_user_id)
  from private.staff_members where id = p_member_id and active
$$;

create function public.svc_member_link_user(p_member_id uuid, p_auth_user_id uuid) returns void
language sql security definer set search_path = '' as $$
  update private.staff_members set auth_user_id = p_auth_user_id where id = p_member_id
$$;

create function public.svc_session_open(p_session_id uuid, p_member_id uuid, p_passkey_id text, p_method text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into private.staff_sessions (session_id, member_id, passkey_id, method)
  values (p_session_id, p_member_id, p_passkey_id, p_method);
  perform private.audit_as(p_member_id, 'Inicio de sesión',
    case p_method when 'passkey' then 'Passkey' when 'pin' then 'PIN temporal' else 'Código de recuperación' end);
end $$;

-- PIN compartido (temporal). employee → persona Empleado; admin → Propietario.
drop function public.staff_pin_login_check(public.staff_role, text, text);
create function public.staff_pin_login_check(p_role public.staff_role, p_pin text, p_ip text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_hash text; v_ok boolean; v_member uuid;
begin
  if not (select pin_login_enabled from public.settings where id = 1) then
    return jsonb_build_object('status', 'disabled');
  end if;
  if private.rate_locked('pin', p_ip, 5, 30) then return jsonb_build_object('status', 'locked'); end if;

  select pin_hash into v_hash from private.staff_pins where role = p_role;
  v_ok := v_hash is not null and p_pin ~ '^\d{4}$' and extensions.crypt(p_pin, v_hash) = v_hash;
  insert into private.auth_attempts (kind, ip, success) values ('pin', p_ip, v_ok);
  if not v_ok then return jsonb_build_object('status', 'invalid'); end if;

  select id into v_member from private.staff_members
  where active and role = case p_role when 'admin' then 'owner'::public.staff_role else 'employee'::public.staff_role end
  order by created_at limit 1;
  if v_member is null then return jsonb_build_object('status', 'invalid'); end if;
  return jsonb_build_object('status', 'ok', 'member_id', v_member);
end $$;

create function public.staff_recovery_check(p_code text, p_ip text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_id bigint; v_member uuid; v_code text := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
begin
  if private.rate_locked('recovery', p_ip, 5, 20) then return jsonb_build_object('status', 'locked'); end if;
  select r.id, r.member_id into v_id, v_member
  from private.recovery_codes r
  join private.staff_members m on m.id = r.member_id and m.active
  where r.used_at is null and length(v_code) = 10 and extensions.crypt(v_code, r.code_hash) = r.code_hash
  limit 1;
  insert into private.auth_attempts (kind, ip, success) values ('recovery', p_ip, v_id is not null);
  if v_id is null then return jsonb_build_object('status', 'invalid'); end if;
  update private.recovery_codes set used_at = now() where id = v_id;
  return jsonb_build_object('status', 'ok', 'member_id', v_member);
end $$;

-- -----------------------------------------------------------------------------
-- RPC del personal
-- -----------------------------------------------------------------------------
create function public.staff_whoami() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('member_id', m.id, 'display_name', m.display_name, 'role', m.role, 'method', s.method)
  from private.staff_sessions s
  join private.staff_members m on m.id = s.member_id
  where s.session_id = private.session_id() and s.revoked_at is null and m.active
$$;

create function public.staff_end_session() returns void
language sql security definer set search_path = '' as $$
  update private.staff_sessions set revoked_at = now() where session_id = private.session_id() and revoked_at is null
$$;

-- -----------------------------------------------------------------------------
-- RPC del Propietario: personas, dispositivos, PIN y recuperación
-- -----------------------------------------------------------------------------
create function private.require_owner() returns void
language plpgsql stable set search_path = '' as $$
begin
  if not private.is_owner() then raise exception 'Solo el Propietario puede hacer esto' using errcode = '42501'; end if;
end $$;

create function public.staff_overview() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_owner();
  return jsonb_build_object(
    'pin_login_enabled', (select pin_login_enabled from public.settings where id = 1),
    'pins_are_default', exists (select 1 from private.staff_pins where is_default),
    'recovery_codes_left', (select count(*) from private.recovery_codes where member_id = private.current_member_id() and used_at is null),
    'current_member_id', private.current_member_id(),
    'current_method', private.session_method(),
    'members', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', m.id, 'display_name', m.display_name, 'role', m.role, 'active', m.active,
        'devices', coalesce((
          select jsonb_agg(jsonb_build_object('id', p.id, 'label', p.label, 'created_at', p.created_at, 'last_used_at', p.last_used_at)
                           order by p.created_at)
          from private.passkeys p where p.member_id = m.id and p.revoked_at is null), '[]'::jsonb))
        order by case m.role when 'owner' then 0 when 'admin' then 1 else 2 end, m.created_at)
      from private.staff_members m), '[]'::jsonb));
end $$;

create function public.staff_member_create(p_display_name text, p_role public.staff_role) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_name text := trim(coalesce(p_display_name, ''));
begin
  perform private.require_owner();
  if p_role not in ('admin', 'employee') then raise exception 'Rol no permitido' using errcode = '22023'; end if;
  if char_length(v_name) not between 1 and 60 then raise exception 'Escribe un nombre (máx. 60 caracteres)' using errcode = '22023'; end if;
  insert into private.staff_members (display_name, role) values (v_name, p_role) returning id into v_id;
  perform private.audit('Persona agregada', null, v_name || ' · ' || case p_role when 'admin' then 'Administrador' else 'Empleado' end);
  return v_id;
end $$;

create function public.staff_member_update(p_member_id uuid, p_display_name text, p_active boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare v_name text := trim(coalesce(p_display_name, '')); v_role public.staff_role;
begin
  perform private.require_owner();
  if char_length(v_name) not between 1 and 60 then raise exception 'Escribe un nombre (máx. 60 caracteres)' using errcode = '22023'; end if;
  select role into v_role from private.staff_members where id = p_member_id;
  if v_role is null then raise exception 'Persona no encontrada' using errcode = '22023'; end if;
  if v_role = 'owner' and not p_active then raise exception 'El Propietario no puede desactivarse' using errcode = '22023'; end if;

  update private.staff_members set display_name = v_name, active = p_active where id = p_member_id;
  if not p_active then
    update private.staff_sessions set revoked_at = now() where member_id = p_member_id and revoked_at is null;
  end if;
  perform private.audit(case when p_active then 'Persona actualizada' else 'Persona desactivada' end, null, v_name);
end $$;

-- Genera el token del QR (vigencia 10 min). Solo se guarda su hash.
create function public.staff_enrollment_create(p_member_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_token text; v_name text; v_exp timestamptz := now() + interval '10 minutes';
begin
  perform private.require_owner();
  select display_name into v_name from private.staff_members where id = p_member_id and active;
  if v_name is null then raise exception 'Persona no encontrada o inactiva' using errcode = '22023'; end if;

  v_token := translate(encode(extensions.gen_random_bytes(32), 'base64'), '+/=', '-_');
  update private.enrollments set expires_at = now() where member_id = p_member_id and used_at is null and expires_at > now();
  insert into private.enrollments (member_id, token_hash, expires_at)
  values (p_member_id, encode(extensions.digest(v_token, 'sha256'), 'hex'), v_exp);
  perform private.audit('Vinculación generada', null, v_name);
  return jsonb_build_object('token', v_token, 'expires_at', v_exp);
end $$;

create function public.staff_passkey_revoke(p_passkey_id text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_label text; v_name text;
begin
  perform private.require_owner();
  update private.passkeys p set revoked_at = now()
  from private.staff_members m
  where p.id = p_passkey_id and m.id = p.member_id and p.revoked_at is null
  returning p.label, m.display_name into v_label, v_name;
  if v_name is null then raise exception 'Dispositivo no encontrado' using errcode = '22023'; end if;
  update private.staff_sessions set revoked_at = now() where passkey_id = p_passkey_id and revoked_at is null;
  perform private.audit('Dispositivo revocado', null, v_name || ' · ' || v_label);
end $$;

create function public.set_pin_login(p_enabled boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_owner();
  if not p_enabled and private.session_method() is distinct from 'passkey' then
    raise exception 'Para desactivar el PIN, entra primero con tu passkey (Face ID)' using errcode = '22023';
  end if;
  perform set_config('app.skip_audit', 'on', true);
  update public.settings set pin_login_enabled = p_enabled where id = 1;
  perform set_config('app.skip_audit', 'off', true);
  if not p_enabled then
    update private.staff_sessions set revoked_at = now() where method = 'pin' and revoked_at is null;
  end if;
  perform private.audit(case when p_enabled then 'Acceso con PIN activado' else 'Acceso con PIN desactivado' end, null, '');
end $$;

-- 8 códigos de un solo uso (XXXXX-XXXXX). Se muestran una vez; se guardan con bcrypt.
create function public.generate_recovery_codes() returns text[]
language plpgsql security definer set search_path = '' as $$
declare
  v_member uuid := private.current_member_id();
  v_alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_codes text[] := '{}'; v_code text; v_bytes bytea;
begin
  perform private.require_owner();
  delete from private.recovery_codes where member_id = v_member;
  for i in 1..8 loop
    v_bytes := extensions.gen_random_bytes(10);
    v_code := '';
    for j in 0..9 loop
      v_code := v_code || substr(v_alphabet, (get_byte(v_bytes, j) % 32) + 1, 1);
    end loop;
    insert into private.recovery_codes (member_id, code_hash) values (v_member, extensions.crypt(v_code, extensions.gen_salt('bf', 8)));
    v_codes := v_codes || (substr(v_code, 1, 5) || '-' || substr(v_code, 6, 5));
  end loop;
  perform private.audit('Códigos de recuperación generados', null, '8 códigos');
  return v_codes;
end $$;

-- Ajustes de rol existentes: el negocio, el banco, los PINs y el catálogo original son del Propietario.
create or replace function public.set_staff_pins(p_employee_pin text, p_admin_pin text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_owner();
  if p_employee_pin !~ '^\d{4}$' or p_admin_pin !~ '^\d{4}$' then
    raise exception 'Cada PIN debe tener exactamente 4 dígitos' using errcode = '22023';
  end if;
  if p_employee_pin = p_admin_pin then
    raise exception 'El PIN de empleado y el de administrador deben ser distintos' using errcode = '22023';
  end if;
  update private.staff_pins set pin_hash = extensions.crypt(p_employee_pin, extensions.gen_salt('bf', 10)), is_default = false, updated_at = now() where role = 'employee';
  update private.staff_pins set pin_hash = extensions.crypt(p_admin_pin,    extensions.gen_salt('bf', 10)), is_default = false, updated_at = now() where role = 'admin';
  perform private.audit('PINs actualizados', null, 'Acceso temporal');
end $$;

create or replace function public.restore_default_catalog() returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_owner();
  perform set_config('app.skip_audit', 'on', true);
  delete from public.services where true;
  insert into public.services (category, name, price, unit, extra_100g, sort_order)
    select * from private.default_catalog();
  perform set_config('app.skip_audit', 'off', true);
  perform private.audit('Catálogo restaurado', null, (select count(*) from public.services) || ' servicios originales');
end $$;

drop function public.staff_security_status();

create or replace function public.get_public_settings() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'business_name', business_name, 'short_name', short_name, 'address', address,
    'whatsapp', whatsapp, 'catalog_url', catalog_url, 'hours', hours,
    'loyalty_policy', loyalty_policy, 'bank_name', bank_name, 'bank_holder', bank_holder,
    'bank_clabe', bank_clabe, 'logo_data_url', logo_data_url, 'pin_login_enabled', pin_login_enabled)
  from public.settings where id = 1
$$;

-- -----------------------------------------------------------------------------
-- RLS: Propietario edita negocio/banco; Administrador y Propietario editan precios.
-- (select ...) evalúa el rol una sola vez por consulta, no por fila.
-- -----------------------------------------------------------------------------
drop policy settings_staff_read on public.settings;
drop policy settings_admin_update on public.settings;
drop policy services_staff_read on public.services;
drop policy services_admin_insert on public.services;
drop policy services_admin_update on public.services;
drop policy services_admin_delete on public.services;
drop policy orders_staff_read on public.orders;
drop policy items_staff_read on public.order_items;
drop policy events_staff_read on public.order_status_events;
drop policy audit_admin_read on public.audit_log;

create policy settings_staff_read   on public.settings for select to authenticated using ((select private.is_staff()));
create policy settings_owner_update on public.settings for update to authenticated using ((select private.is_owner())) with check ((select private.is_owner()));

create policy services_staff_read    on public.services for select to authenticated using ((select private.is_staff()));
create policy services_admin_insert  on public.services for insert to authenticated with check ((select private.is_admin()));
create policy services_admin_update  on public.services for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy services_admin_delete  on public.services for delete to authenticated using ((select private.is_admin()));

create policy orders_staff_read  on public.orders              for select to authenticated using ((select private.is_staff()));
create policy items_staff_read   on public.order_items         for select to authenticated using ((select private.is_staff()));
create policy events_staff_read  on public.order_status_events for select to authenticated using ((select private.is_staff()));
create policy audit_admin_read   on public.audit_log           for select to authenticated using ((select private.is_admin()));

-- -----------------------------------------------------------------------------
-- Permisos de ejecución
-- -----------------------------------------------------------------------------
revoke execute on all functions in schema private from public;
grant execute on function private.jwt_role(), private.is_staff(), private.is_admin(), private.is_owner(),
  private.session_id() to authenticated;

revoke all on function
  public.svc_rate_check(text, text), public.svc_rate_record(text, text, boolean),
  public.svc_challenge_put(text, text, uuid), public.svc_challenge_take(uuid, text),
  public.svc_enrollment_lookup(text), public.svc_enrollment_complete(uuid, text, text, bigint, text[], text),
  public.svc_passkey_lookup(text), public.svc_passkey_touch(text, bigint),
  public.svc_member(uuid), public.svc_member_link_user(uuid, uuid),
  public.svc_session_open(uuid, uuid, text, text),
  public.staff_pin_login_check(public.staff_role, text, text), public.staff_recovery_check(text, text)
  from public, anon, authenticated;
grant execute on function
  public.svc_rate_check(text, text), public.svc_rate_record(text, text, boolean),
  public.svc_challenge_put(text, text, uuid), public.svc_challenge_take(uuid, text),
  public.svc_enrollment_lookup(text), public.svc_enrollment_complete(uuid, text, text, bigint, text[], text),
  public.svc_passkey_lookup(text), public.svc_passkey_touch(text, bigint),
  public.svc_member(uuid), public.svc_member_link_user(uuid, uuid),
  public.svc_session_open(uuid, uuid, text, text),
  public.staff_pin_login_check(public.staff_role, text, text), public.staff_recovery_check(text, text)
  to service_role;

revoke all on function
  public.staff_whoami(), public.staff_end_session(), public.staff_overview(),
  public.staff_member_create(text, public.staff_role), public.staff_member_update(uuid, text, boolean),
  public.staff_enrollment_create(uuid), public.staff_passkey_revoke(text),
  public.set_pin_login(boolean), public.generate_recovery_codes()
  from public, anon;
grant execute on function
  public.staff_whoami(), public.staff_end_session(), public.staff_overview(),
  public.staff_member_create(text, public.staff_role), public.staff_member_update(uuid, text, boolean),
  public.staff_enrollment_create(uuid), public.staff_passkey_revoke(text),
  public.set_pin_login(boolean), public.generate_recovery_codes()
  to authenticated;

revoke all on private.staff_members, private.passkeys, private.enrollments, private.webauthn_challenges,
              private.staff_sessions, private.recovery_codes from public, anon, authenticated;
