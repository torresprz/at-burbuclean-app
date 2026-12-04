-- =====================================================================
-- 0. Limpieza del esquema anterior (versión con PIN en cada llamada).
--    Decisión: empezar de cero; los datos previos no se migran.
-- =====================================================================
drop view if exists public.public_prices;
drop function if exists public.create_order_with_pin(text, text, text, text, boolean, boolean, text, numeric, jsonb, numeric, numeric, numeric, text, date);
drop function if exists public.get_orders_with_pin(text);
drop function if exists public.track_order(text);
drop function if exists public.update_order_status_with_pin(text, uuid, text, text, numeric);
drop function if exists public.update_settings_with_pin(text, numeric, numeric, numeric, numeric, numeric, numeric, numeric, numeric, text, text);
drop function if exists public.verify_pin(text, text);
drop table if exists public.orders cascade;
drop table if exists public.business_settings cascade;
drop function if exists public.set_updated_at();

-- =============================================================================
-- Burbuclean — esquema inicial
--   * Todo acceso de escritura a pedidos pasa por funciones RPC que validan rol
--     y calculan importes en el servidor (el cliente nunca envía precios).
--   * RLS activo en todas las tablas expuestas.
--   * Datos sensibles (PINs, intentos de acceso) viven en el esquema `private`,
--     que PostgREST no expone.
-- =============================================================================

create extension if not exists pgcrypto with schema extensions;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- Tipos
-- -----------------------------------------------------------------------------
create type public.staff_role     as enum ('employee', 'admin');
create type public.order_status   as enum ('recibido', 'lavando', 'planchando', 'listo', 'entregado');
create type public.payment_status as enum ('pendiente', 'anticipo', 'pagado');
create type public.service_unit   as enum ('kg', 'pza');
create type public.service_type   as enum ('mostrador', 'domicilio');
create type public.discount_key   as enum ('none', 'loyalty3', 'loyalty5');

-- -----------------------------------------------------------------------------
-- Helpers de rol (leen app_metadata del JWT; solo el servidor puede escribirlo)
-- -----------------------------------------------------------------------------
create function private.jwt_role() returns public.staff_role
language sql stable set search_path = '' as $$
  select case auth.jwt() -> 'app_metadata' ->> 'staff_role'
           when 'employee' then 'employee'::public.staff_role
           when 'admin'    then 'admin'::public.staff_role
         end
$$;

create function private.is_staff() returns boolean
language sql stable set search_path = '' as $$ select private.jwt_role() is not null $$;

create function private.is_admin() returns boolean
language sql stable set search_path = '' as $$ select private.jwt_role() = 'admin' $$;

grant execute on function private.jwt_role(), private.is_staff(), private.is_admin() to authenticated;

create function private.money(v numeric) returns text
language sql immutable set search_path = '' as $$
  select '$' || to_char(coalesce(v, 0), 'FM999,999,990.00')
$$;

create function private.request_ip() returns text
language sql stable set search_path = '' as $$
  select coalesce(
    nullif(split_part(current_setting('request.headers', true)::json ->> 'x-forwarded-for', ',', 1), ''),
    current_setting('request.headers', true)::json ->> 'cf-connecting-ip',
    'unknown'
  )
$$;

create function private.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- -----------------------------------------------------------------------------
-- Tablas privadas
-- -----------------------------------------------------------------------------
create table private.staff_pins (
  role       public.staff_role primary key,
  pin_hash   text not null,
  is_default boolean not null default true,
  updated_at timestamptz not null default now()
);

create table private.auth_attempts (
  id      bigint generated always as identity primary key,
  kind    text not null check (kind in ('pin', 'track')),
  ip      text not null,
  success boolean not null,
  at      timestamptz not null default now()
);
create index auth_attempts_lookup_idx on private.auth_attempts (kind, ip, at desc);
create index auth_attempts_global_idx on private.auth_attempts (kind, at desc) where not success;

-- -----------------------------------------------------------------------------
-- Tablas públicas
-- -----------------------------------------------------------------------------
create table public.settings (
  id             smallint primary key default 1 check (id = 1),
  business_name  text not null check (char_length(business_name) between 1 and 120),
  short_name     text not null check (char_length(short_name) between 1 and 60),
  address        text not null default '' check (char_length(address) <= 240),
  whatsapp       text not null default '' check (whatsapp ~ '^\d{0,15}$'),
  catalog_url    text not null default '' check (catalog_url = '' or catalog_url ~ '^https://'),
  hours          text not null default '' check (char_length(hours) <= 160),
  loyalty_policy text not null default '' check (char_length(loyalty_policy) <= 240),
  bank_name      text not null default '' check (char_length(bank_name) <= 80),
  bank_holder    text not null default '' check (char_length(bank_holder) <= 120),
  bank_clabe     text not null default '' check (bank_clabe = '' or bank_clabe ~ '^\d{18}$'),
  logo_data_url  text not null default '' check (logo_data_url = '' or (logo_data_url like 'data:image/%' and char_length(logo_data_url) <= 400000)),
  next_folio     integer not null default 1001 check (next_folio > 0),
  updated_at     timestamptz not null default now()
);

create table public.services (
  id         uuid primary key default gen_random_uuid(),
  category   text not null check (category in (
               'Lavado por Kilo', 'Planchado', 'Blancos y Cama', 'Chamarras y Chalecos',
               'Tapetes, Hogar y Peluches', 'Calzado y Especiales')),
  name       text not null check (char_length(name) between 1 and 120),
  price      numeric(10,2) not null check (price >= 0),
  unit       public.service_unit not null default 'pza',
  extra_100g numeric(10,2) check (extra_100g is null or (extra_100g >= 0 and unit = 'kg')),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index services_sort_idx on public.services (category, sort_order, name);

create table public.orders (
  id              uuid primary key default gen_random_uuid(),
  folio           integer not null unique,
  code            text not null check (code ~ '^[A-HJ-NP-Z2-9]{4}$'),
  customer_name   text not null check (char_length(customer_name) between 1 and 120),
  customer_phone  text not null default '' check (customer_phone ~ '^\d{0,15}$'),
  service_type    public.service_type not null default 'mostrador',
  delivery_fee    numeric(10,2) not null default 0 check (delivery_fee >= 0),
  delivery_date   date,
  delivery_time   time,
  subtotal        numeric(10,2) not null check (subtotal >= 0),
  discount_key    public.discount_key not null default 'none',
  discount_pct    smallint not null default 0 check (discount_pct between 0 and 100),
  discount_amount numeric(10,2) not null default 0 check (discount_amount >= 0),
  total           numeric(10,2) not null check (total >= 0),
  payment_status  public.payment_status not null default 'pendiente',
  advance_paid    numeric(10,2) not null default 0 check (advance_paid >= 0 and advance_paid <= total),
  customer_notes  text not null default '' check (char_length(customer_notes) <= 500),
  internal_notes  text not null default '' check (char_length(internal_notes) <= 500),
  status          public.order_status not null default 'recibido',
  created_by      public.staff_role,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index orders_created_idx on public.orders (created_at desc);
create index orders_status_idx on public.orders (status);

create table public.order_items (
  id          bigint generated always as identity primary key,
  order_id    uuid not null references public.orders (id) on delete cascade,
  position    smallint not null,
  service_id  uuid references public.services (id) on delete set null,
  name        text not null,
  unit        public.service_unit not null,
  qty         numeric(10,1) not null check (qty > 0),
  unit_price  numeric(10,2) not null,
  extra_100g  numeric(10,2),
  subtotal    numeric(10,2) not null,
  breakdown   text not null,
  unique (order_id, position)
);

create table public.order_status_events (
  order_id uuid not null references public.orders (id) on delete cascade,
  status   public.order_status not null,
  at       timestamptz not null default now(),
  primary key (order_id, status)
);

create table public.audit_log (
  id     bigint generated always as identity primary key,
  at     timestamptz not null default now(),
  actor  public.staff_role,
  action text not null,
  folio  integer,
  detail text not null default ''
);
create index audit_log_at_idx on public.audit_log (at desc);

create trigger settings_touch before update on public.settings for each row execute function private.touch_updated_at();
create trigger services_touch before update on public.services for each row execute function private.touch_updated_at();
create trigger orders_touch   before update on public.orders   for each row execute function private.touch_updated_at();

-- -----------------------------------------------------------------------------
-- Auditoría
-- -----------------------------------------------------------------------------
create function private.audit(p_action text, p_folio integer, p_detail text) returns void
language sql security definer set search_path = '' as $$
  insert into public.audit_log (actor, action, folio, detail)
  values (private.jwt_role(), p_action, p_folio, coalesce(p_detail, ''))
$$;

create function private.audit_services() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if current_setting('app.skip_audit', true) = 'on' then return null; end if;
  if tg_op = 'INSERT' then
    perform private.audit('Servicio agregado', null, new.name || ' (' || private.money(new.price) || ')');
  elsif tg_op = 'UPDATE' then
    perform private.audit('Servicio editado', null, new.name || ' (' || private.money(new.price) || ')');
  else
    perform private.audit('Servicio eliminado', null, old.name);
  end if;
  return null;
end $$;
create trigger services_audit after insert or update or delete on public.services
  for each row execute function private.audit_services();

-- El trigger de settings audita "Ajustes guardados"; al crear folio no queremos ese ruido.
create function private.guard_settings() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_max integer;
begin
  if new.next_folio <> old.next_folio then
    select coalesce(max(folio), 0) into v_max from public.orders;
    if new.next_folio <= v_max then
      raise exception 'El folio siguiente debe ser mayor a %', v_max using errcode = '22023';
    end if;
    -- Solo el incremento automático de create_order (+1) no se audita.
    if new.next_folio = old.next_folio + 1 and (to_jsonb(new) - 'next_folio' - 'updated_at') = (to_jsonb(old) - 'next_folio' - 'updated_at') then
      return new;
    end if;
  end if;
  if current_setting('app.skip_audit', true) is distinct from 'on' then
    perform private.audit('Ajustes guardados', null, 'Negocio y banco');
  end if;
  return new;
end $$;

create trigger settings_guard before update on public.settings
  for each row execute function private.guard_settings();

-- -----------------------------------------------------------------------------
-- Cálculo de importes (misma regla que el mockup: kg en décimas, tarifa 100 g)
-- -----------------------------------------------------------------------------
create function private.calc_line(p_price numeric, p_unit public.service_unit, p_extra_100g numeric, p_qty numeric,
                                  out qty numeric, out subtotal numeric, out breakdown text)
language plpgsql immutable set search_path = '' as $$
declare
  v_tenths integer; v_whole integer; v_extra integer; v_whole_total numeric; v_extra_total numeric;
begin
  if p_unit = 'kg' then
    v_tenths := round(greatest(coalesce(p_qty, 0), 0) * 10);
    qty      := trim_scale(v_tenths / 10.0);
    v_whole  := v_tenths / 10;
    v_extra  := v_tenths % 10;
    if p_extra_100g is not null and v_extra > 0 then
      v_whole_total := round(v_whole * p_price, 2);
      v_extra_total := round(v_extra * p_extra_100g, 2);
      subtotal := v_whole_total + v_extra_total;
      breakdown := case when v_whole > 0
        then v_whole || ' kg × ' || private.money(p_price) || ' + ' || v_extra || '×100g × ' || private.money(p_extra_100g) || ' = ' || private.money(subtotal)
        else v_extra || '×100g × ' || private.money(p_extra_100g) || ' = ' || private.money(subtotal) end;
    else
      subtotal  := round(qty * p_price, 2);
      breakdown := qty || ' kg × ' || private.money(p_price) || ' = ' || private.money(subtotal);
    end if;
  else
    qty       := greatest(1, round(coalesce(p_qty, 1)));
    subtotal  := round(qty * p_price, 2);
    breakdown := qty || ' ' || case when qty = 1 then 'pza' else 'pzas' end || ' × ' || private.money(p_price) || ' = ' || private.money(subtotal);
  end if;
end $$;

create function private.discount_pct(p_key public.discount_key) returns smallint
language sql immutable set search_path = '' as $$
  select case p_key when 'loyalty3' then 15 when 'loyalty5' then 25 else 0 end::smallint
$$;

create function private.gen_code() returns text
language plpgsql volatile set search_path = '' as $$
declare
  v_abc constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_bytes bytea := extensions.gen_random_bytes(4);
  v_out text := '';
begin
  for i in 0..3 loop
    v_out := v_out || substr(v_abc, (get_byte(v_bytes, i) % 32) + 1, 1);
  end loop;
  return v_out;
end $$;

-- -----------------------------------------------------------------------------
-- RPC: acceso de personal (solo lo invoca la Edge Function con service_role)
-- -----------------------------------------------------------------------------
create function public.staff_pin_login_check(p_role public.staff_role, p_pin text, p_ip text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_hash text; v_ok boolean;
begin
  if (select count(*) from private.auth_attempts
       where kind = 'pin' and ip = p_ip and not success and at > now() - interval '15 minutes') >= 5
     or (select count(*) from private.auth_attempts
       where kind = 'pin' and not success and at > now() - interval '15 minutes') >= 30 then
    return 'locked';
  end if;

  select pin_hash into v_hash from private.staff_pins where role = p_role;
  v_ok := v_hash is not null and p_pin ~ '^\d{4}$' and extensions.crypt(p_pin, v_hash) = v_hash;

  insert into private.auth_attempts (kind, ip, success) values ('pin', p_ip, v_ok);
  if v_ok then
    insert into public.audit_log (actor, action, detail)
    values (p_role, 'Inicio de sesión', case p_role when 'admin' then 'Administrador' else 'Empleado' end);
    return 'ok';
  end if;
  return 'invalid';
end $$;
revoke all on function public.staff_pin_login_check(public.staff_role, text, text) from public, anon, authenticated;
grant execute on function public.staff_pin_login_check(public.staff_role, text, text) to service_role;

-- -----------------------------------------------------------------------------
-- RPC: públicas (cliente final, sin sesión)
-- -----------------------------------------------------------------------------
create function public.get_public_settings() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'business_name', business_name, 'short_name', short_name, 'address', address,
    'whatsapp', whatsapp, 'catalog_url', catalog_url, 'hours', hours,
    'loyalty_policy', loyalty_policy, 'bank_name', bank_name, 'bank_holder', bank_holder,
    'bank_clabe', bank_clabe, 'logo_data_url', logo_data_url)
  from public.settings where id = 1
$$;

create function public.track_order(p_folio integer, p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_ip text := private.request_ip();
  v_order public.orders;
begin
  if (select count(*) from private.auth_attempts
       where kind = 'track' and ip = v_ip and not success and at > now() - interval '15 minutes') >= 20 then
    raise exception 'Demasiados intentos. Espera unos minutos.' using errcode = 'P0429';
  end if;

  select * into v_order from public.orders
   where folio = p_folio and code = upper(trim(coalesce(p_code, '')));

  if v_order.id is null then
    insert into private.auth_attempts (kind, ip, success) values ('track', v_ip, false);
    return null;
  end if;

  return jsonb_build_object(
    'id', v_order.id, 'folio', v_order.folio, 'code', v_order.code,
    'customer_name', v_order.customer_name, 'service_type', v_order.service_type,
    'delivery_fee', v_order.delivery_fee, 'delivery_date', v_order.delivery_date,
    'delivery_time', to_char(v_order.delivery_time, 'HH24:MI'),
    'subtotal', v_order.subtotal, 'discount_key', v_order.discount_key,
    'discount_pct', v_order.discount_pct, 'discount_amount', v_order.discount_amount,
    'total', v_order.total, 'payment_status', v_order.payment_status,
    'advance_paid', v_order.advance_paid, 'customer_notes', v_order.customer_notes,
    'status', v_order.status, 'created_at', v_order.created_at, 'updated_at', v_order.updated_at,
    'items', coalesce((select jsonb_agg(jsonb_build_object(
                'name', i.name, 'unit', i.unit, 'qty', i.qty, 'unit_price', i.unit_price,
                'subtotal', i.subtotal, 'breakdown', i.breakdown) order by i.position)
              from public.order_items i where i.order_id = v_order.id), '[]'::jsonb),
    'events', coalesce((select jsonb_object_agg(e.status, e.at)
              from public.order_status_events e where e.order_id = v_order.id), '{}'::jsonb)
  );
end $$;

grant execute on function public.get_public_settings(), public.track_order(integer, text) to anon, authenticated;

-- -----------------------------------------------------------------------------
-- RPC: personal (empleado y administrador)
-- -----------------------------------------------------------------------------
create function public.create_order(p_input jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_items jsonb := coalesce(p_input -> 'items', '[]'::jsonb);
  v_item jsonb; v_svc public.services; v_line record;
  v_lines jsonb := '[]'::jsonb;
  v_subtotal numeric := 0; v_pct smallint; v_discount numeric; v_fee numeric := 0; v_total numeric;
  v_service_type public.service_type := coalesce(p_input ->> 'service_type', 'mostrador')::public.service_type;
  v_discount_key public.discount_key := coalesce(p_input ->> 'discount_key', 'none')::public.discount_key;
  v_payment public.payment_status := coalesce(p_input ->> 'payment_status', 'pendiente')::public.payment_status;
  v_advance numeric; v_folio integer; v_order_id uuid; v_code text := private.gen_code();
  v_name text := trim(coalesce(p_input ->> 'customer_name', ''));
  v_pos smallint := 0;
begin
  if not private.is_staff() then raise exception 'No autorizado' using errcode = '42501'; end if;
  if v_name = '' then raise exception 'Escribe el nombre del cliente' using errcode = '22023'; end if;
  if jsonb_typeof(v_items) <> 'array' or jsonb_array_length(v_items) = 0 then
    raise exception 'Agrega al menos un servicio' using errcode = '22023';
  end if;
  if jsonb_array_length(v_items) > 60 then raise exception 'Demasiados conceptos' using errcode = '22023'; end if;

  for v_item in select * from jsonb_array_elements(v_items) loop
    select * into v_svc from public.services where id = (v_item ->> 'service_id')::uuid;
    if v_svc.id is null then raise exception 'Servicio no encontrado' using errcode = '22023'; end if;
    if coalesce((v_item ->> 'qty')::numeric, 0) <= 0 or (v_item ->> 'qty')::numeric > 999 then
      raise exception 'Cantidad inválida para %', v_svc.name using errcode = '22023';
    end if;
    select * into v_line from private.calc_line(v_svc.price, v_svc.unit, v_svc.extra_100g, (v_item ->> 'qty')::numeric);
    if v_line.qty <= 0 then raise exception 'Cantidad inválida para %', v_svc.name using errcode = '22023'; end if;
    v_pos := v_pos + 1;
    v_subtotal := v_subtotal + v_line.subtotal;
    v_lines := v_lines || jsonb_build_object('position', v_pos, 'service_id', v_svc.id, 'name', v_svc.name,
      'unit', v_svc.unit, 'qty', v_line.qty, 'unit_price', v_svc.price, 'extra_100g', v_svc.extra_100g,
      'subtotal', v_line.subtotal, 'breakdown', v_line.breakdown);
  end loop;

  v_subtotal := round(v_subtotal, 2);
  v_pct := private.discount_pct(v_discount_key);
  v_discount := round(v_subtotal * v_pct / 100.0, 2);
  if v_service_type = 'domicilio' then
    v_fee := round(greatest(coalesce((p_input ->> 'delivery_fee')::numeric, 0), 0), 2);
  end if;
  v_total := greatest(round(v_subtotal - v_discount + v_fee, 2), 0);
  v_advance := case v_payment
    when 'pagado' then v_total
    when 'anticipo' then least(v_total, greatest(round(coalesce((p_input ->> 'advance_paid')::numeric, 0), 2), 0))
    else 0 end;

  update public.settings set next_folio = next_folio + 1 where id = 1 returning next_folio - 1 into v_folio;
  insert into public.orders (folio, code, customer_name, customer_phone, service_type, delivery_fee,
      delivery_date, delivery_time, subtotal, discount_key, discount_pct, discount_amount, total,
      payment_status, advance_paid, customer_notes, internal_notes, created_by)
  values (v_folio, v_code, v_name, regexp_replace(coalesce(p_input ->> 'customer_phone', ''), '\D', '', 'g'),
      v_service_type, v_fee, nullif(p_input ->> 'delivery_date', '')::date, nullif(p_input ->> 'delivery_time', '')::time,
      v_subtotal, v_discount_key, v_pct, v_discount, v_total, v_payment, v_advance,
      trim(coalesce(p_input ->> 'customer_notes', '')), trim(coalesce(p_input ->> 'internal_notes', '')),
      private.jwt_role())
  returning id into v_order_id;

  insert into public.order_items (order_id, position, service_id, name, unit, qty, unit_price, extra_100g, subtotal, breakdown)
  select v_order_id, (l ->> 'position')::smallint, (l ->> 'service_id')::uuid, l ->> 'name', (l ->> 'unit')::public.service_unit,
         (l ->> 'qty')::numeric, (l ->> 'unit_price')::numeric, (l ->> 'extra_100g')::numeric,
         (l ->> 'subtotal')::numeric, l ->> 'breakdown'
    from jsonb_array_elements(v_lines) l;

  insert into public.order_status_events (order_id, status) values (v_order_id, 'recibido');
  perform private.audit('Nota creada', v_folio, v_name || ' · ' || private.money(v_total));

  return jsonb_build_object('id', v_order_id, 'folio', v_folio, 'code', v_code);
end $$;

create function public.set_order_status(p_order_id uuid, p_status public.order_status) returns void
language plpgsql security definer set search_path = '' as $$
declare v_folio integer;
begin
  if not private.is_staff() then raise exception 'No autorizado' using errcode = '42501'; end if;
  update public.orders set status = p_status where id = p_order_id and status <> p_status returning folio into v_folio;
  if v_folio is null then return; end if;
  insert into public.order_status_events (order_id, status) values (p_order_id, p_status)
    on conflict (order_id, status) do update set at = now();
  perform private.audit('Etapa actualizada', v_folio, '→ ' || initcap(p_status::text));
end $$;

create function public.set_order_payment(p_order_id uuid, p_status public.payment_status, p_advance numeric) returns void
language plpgsql security definer set search_path = '' as $$
declare v_folio integer; v_advance numeric;
begin
  if not private.is_staff() then raise exception 'No autorizado' using errcode = '42501'; end if;
  update public.orders
     set payment_status = p_status,
         advance_paid = case p_status
           when 'pagado' then total
           when 'anticipo' then least(total, greatest(round(coalesce(p_advance, 0), 2), 0))
           else 0 end
   where id = p_order_id
   returning folio, advance_paid into v_folio, v_advance;
  if v_folio is null then raise exception 'Pedido no encontrado' using errcode = '22023'; end if;
  perform private.audit('Pago actualizado', v_folio,
    case p_status when 'anticipo' then 'Anticipo ' || private.money(v_advance) else initcap(p_status::text) end);
end $$;

create function public.delete_order(p_order_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_folio integer; v_name text;
begin
  if not private.is_admin() then raise exception 'Solo el administrador puede eliminar pedidos' using errcode = '42501'; end if;
  delete from public.orders where id = p_order_id returning folio, customer_name into v_folio, v_name;
  if v_folio is not null then perform private.audit('Pedido eliminado', v_folio, v_name); end if;
end $$;

-- -----------------------------------------------------------------------------
-- RPC: administrador
-- -----------------------------------------------------------------------------
create function public.set_staff_pins(p_employee_pin text, p_admin_pin text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'No autorizado' using errcode = '42501'; end if;
  if p_employee_pin !~ '^\d{4}$' or p_admin_pin !~ '^\d{4}$' then
    raise exception 'Cada PIN debe tener exactamente 4 dígitos' using errcode = '22023';
  end if;
  if p_employee_pin = p_admin_pin then
    raise exception 'El PIN de empleado y el de administrador deben ser distintos' using errcode = '22023';
  end if;
  update private.staff_pins set pin_hash = extensions.crypt(p_employee_pin, extensions.gen_salt('bf', 10)), is_default = false, updated_at = now() where role = 'employee';
  update private.staff_pins set pin_hash = extensions.crypt(p_admin_pin,    extensions.gen_salt('bf', 10)), is_default = false, updated_at = now() where role = 'admin';
  perform private.audit('PINs actualizados', null, 'Seguridad de roles');
end $$;

create function public.staff_security_status() returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when private.is_admin()
    then jsonb_build_object('pins_are_default', exists (select 1 from private.staff_pins where is_default))
  end
$$;

-- Catálogo original (59 servicios del catálogo de WhatsApp de Burbuclean)
create function private.default_catalog()
returns table (category text, name text, price numeric, unit public.service_unit, extra_100g numeric, sort_order integer)
language sql immutable set search_path = '' as $$
  select c.category, c.name, c.price, c.unit::public.service_unit, c.extra_100g, (row_number() over ())::integer
  from (values
    ('Lavado por Kilo','Lavado por kilo',26,'kg',null::numeric),
    ('Lavado por Kilo','Lavado por kilo – Exprés',35,'kg',3.80),
    ('Lavado por Kilo','Lavado de ropa de trabajo',34,'kg',null),
    ('Planchado','Pieza de planchado - Estándar',15,'pza',null),
    ('Planchado','Pieza de planchado - Tallas grandes',20,'pza',null),
    ('Planchado','Media docena de planchado - Estándar',75,'pza',null),
    ('Planchado','Docena de planchado - Estándar',145,'pza',null),
    ('Planchado','Media docena de planchado — Tallas grandes',90,'pza',null),
    ('Planchado','Docena de planchado — Tallas grandes',170,'pza',null),
    ('Planchado','Planchado de vestido',30,'pza',null),
    ('Planchado','Planchado de vestido largo',40,'pza',null),
    ('Planchado','Almidonado de prendas (Por pieza)',5,'pza',null),
    ('Blancos y Cama','Cobertor / Edredón individual',80,'pza',null),
    ('Blancos y Cama','Cobertor / Edredón matrimonial',90,'pza',null),
    ('Blancos y Cama','Cobertor / Edredón king / queen',110,'pza',null),
    ('Blancos y Cama','Cobertor extra grande / grueso',140,'pza',null),
    ('Blancos y Cama','Colcha individual',70,'pza',null),
    ('Blancos y Cama','Colcha matrimonial',80,'pza',null),
    ('Blancos y Cama','Colcha king / queen',90,'pza',null),
    ('Blancos y Cama','Juego de sábanas individual',50,'pza',null),
    ('Blancos y Cama','Juego de sábanas matrimonial',60,'pza',null),
    ('Blancos y Cama','Juego de sábanas queen / king',70,'pza',null),
    ('Blancos y Cama','Juego de sábanas polares individual',70,'pza',null),
    ('Blancos y Cama','Juego de sábanas polares matrimonial',80,'pza',null),
    ('Blancos y Cama','Juego de sábanas polares queen / king',90,'pza',null),
    ('Blancos y Cama','Cubre Colchón',150,'pza',null),
    ('Blancos y Cama','Almohada chica',50,'pza',null),
    ('Blancos y Cama','Almohada mediana',60,'pza',null),
    ('Blancos y Cama','Almohada grande',70,'pza',null),
    ('Blancos y Cama','Almohada extra grande / gruesa',80,'pza',null),
    ('Blancos y Cama','Bolsa de dormir (Sleeping bag)',90,'pza',null),
    ('Chamarras y Chalecos','Chamarra chica',40,'pza',null),
    ('Chamarras y Chalecos','Chamarra mediana',50,'pza',null),
    ('Chamarras y Chalecos','Chamarra grande',60,'pza',null),
    ('Chamarras y Chalecos','Chamarra extra grande',70,'pza',null),
    ('Chamarras y Chalecos','Chaleco chico',30,'pza',null),
    ('Chamarras y Chalecos','Chaleco mediano',40,'pza',null),
    ('Chamarras y Chalecos','Chaleco grande',50,'pza',null),
    ('Chamarras y Chalecos','Chaleco extra grande',60,'pza',null),
    ('Tapetes, Hogar y Peluches','Tapete chico',40,'pza',null),
    ('Tapetes, Hogar y Peluches','Tapete mediano',50,'pza',null),
    ('Tapetes, Hogar y Peluches','Tapete grande',80,'pza',null),
    ('Tapetes, Hogar y Peluches','Tapete extra grande',100,'pza',null),
    ('Tapetes, Hogar y Peluches','Cojín chico',30,'pza',null),
    ('Tapetes, Hogar y Peluches','Cojín mediano',40,'pza',null),
    ('Tapetes, Hogar y Peluches','Cojín grande',50,'pza',null),
    ('Tapetes, Hogar y Peluches','Fundas de sala',90,'pza',null),
    ('Tapetes, Hogar y Peluches','Bata de dormir',50,'pza',null),
    ('Tapetes, Hogar y Peluches','Peluche chico',35,'pza',null),
    ('Tapetes, Hogar y Peluches','Peluche mediano',45,'pza',null),
    ('Tapetes, Hogar y Peluches','Peluche grande',60,'pza',null),
    ('Tapetes, Hogar y Peluches','Peluche extra grande',80,'pza',null),
    ('Calzado y Especiales','Limpieza de Tenis',50,'pza',null),
    ('Calzado y Especiales','Pantuflas',30,'pza',null),
    ('Calzado y Especiales','Gorra',20,'pza',null),
    ('Calzado y Especiales','Mochila',40,'pza',null),
    ('Calzado y Especiales','Desmanchado básico',15,'pza',null),
    ('Calzado y Especiales','Desmanchado intensivo',30,'pza',null),
    ('Calzado y Especiales','Teñido de prendas',80,'pza',null)
  ) as c(category, name, price, unit, extra_100g)
$$;

create function public.restore_default_catalog() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'No autorizado' using errcode = '42501'; end if;
  perform set_config('app.skip_audit', 'on', true);
  delete from public.services where true;
  insert into public.services (category, name, price, unit, extra_100g, sort_order)
    select * from private.default_catalog();
  perform set_config('app.skip_audit', 'off', true);
  perform private.audit('Catálogo restaurado', null, (select count(*) from public.services) || ' servicios originales');
end $$;

revoke all on function public.create_order(jsonb), public.set_order_status(uuid, public.order_status),
  public.set_order_payment(uuid, public.payment_status, numeric), public.delete_order(uuid),
  public.set_staff_pins(text, text), public.staff_security_status(), public.restore_default_catalog()
  from public, anon;
grant execute on function public.create_order(jsonb), public.set_order_status(uuid, public.order_status),
  public.set_order_payment(uuid, public.payment_status, numeric), public.delete_order(uuid),
  public.set_staff_pins(text, text), public.staff_security_status(), public.restore_default_catalog()
  to authenticated;

-- -----------------------------------------------------------------------------
-- RLS
-- -----------------------------------------------------------------------------
alter table public.settings            enable row level security;
alter table public.services            enable row level security;
alter table public.orders              enable row level security;
alter table public.order_items         enable row level security;
alter table public.order_status_events enable row level security;
alter table public.audit_log           enable row level security;

revoke all on public.settings, public.services, public.orders, public.order_items,
              public.order_status_events, public.audit_log from anon, authenticated;

grant select on public.settings, public.services, public.orders, public.order_items,
                public.order_status_events, public.audit_log to authenticated;
grant update (business_name, short_name, address, whatsapp, catalog_url, hours, loyalty_policy,
              bank_name, bank_holder, bank_clabe, logo_data_url, next_folio) on public.settings to authenticated;
grant insert, update, delete on public.services to authenticated;

create policy settings_staff_read   on public.settings for select to authenticated using (private.is_staff());
create policy settings_admin_update on public.settings for update to authenticated using (private.is_admin()) with check (private.is_admin());

create policy services_staff_read    on public.services for select to authenticated using (private.is_staff());
create policy services_admin_insert  on public.services for insert to authenticated with check (private.is_admin());
create policy services_admin_update  on public.services for update to authenticated using (private.is_admin()) with check (private.is_admin());
create policy services_admin_delete  on public.services for delete to authenticated using (private.is_admin());

create policy orders_staff_read  on public.orders              for select to authenticated using (private.is_staff());
create policy items_staff_read   on public.order_items         for select to authenticated using (private.is_staff());
create policy events_staff_read  on public.order_status_events for select to authenticated using (private.is_staff());
create policy audit_admin_read   on public.audit_log           for select to authenticated using (private.is_admin());

-- Funciones internas: nadie las invoca directamente salvo los helpers de rol usados en RLS
revoke execute on all functions in schema private from public;
grant execute on function private.jwt_role(), private.is_staff(), private.is_admin() to authenticated;

-- Realtime para que el personal vea cambios al instante
alter publication supabase_realtime add table public.orders;

-- -----------------------------------------------------------------------------
-- Datos iniciales
-- -----------------------------------------------------------------------------
insert into public.settings (business_name, short_name, address, whatsapp, catalog_url, hours, loyalty_policy, next_folio)
values ('Burbuclean Lavandería & Planchaduría', 'Burbuclean',
        'C. Belisario Domínguez 88-MZ 019, Coacalco, 55700 San Francisco Coacalco, Méx.',
        '5598351729', 'https://wa.me/c/5215598351729',
        'Lun–Vie 9:00 a 18:30 · Sáb 9:00 a 14:00',
        'Descuentos de lealtad: 3ª visita (-15%) y 5ª visita (-25%) aplicables en lavado o planchado.',
        1001);

-- PINs iniciales conocidos (1234 / 2026). La app obliga a cambiarlos: is_default = true.
insert into private.staff_pins (role, pin_hash, is_default) values
  ('employee', extensions.crypt('1234', extensions.gen_salt('bf', 10)), true),
  ('admin',    extensions.crypt('2026', extensions.gen_salt('bf', 10)), true);

select set_config('app.skip_audit', 'on', true);
insert into public.services (category, name, price, unit, extra_100g, sort_order)
  select * from private.default_catalog();
select set_config('app.skip_audit', 'off', true);
