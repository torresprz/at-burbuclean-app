-- =============================================================================
-- Directorio de clientes
--
--   * Un cliente = un teléfono (normalizado a 10 dígitos para México; los
--     internacionales se guardan con lada). El teléfono es la llave natural:
--     es lo que identifica a la persona en WhatsApp.
--   * Se alimenta solo: cada nota con teléfono crea o liga al cliente (trigger),
--     y lleva conteo de pedidos y última visita para ordenar por recientes.
--   * Escritura manual (editar, eliminar, importar .vcf) solo vía RPC de
--     Administrador/Propietario; el personal solo lee.
-- =============================================================================

create function private.normalize_phone(p text) returns text
language sql immutable set search_path = '' as $$
  select case
           when d ~ '^521\d{10}$' then right(d, 10)   -- WhatsApp MX: +52 1 55...
           when d ~ '^52\d{10}$'  then right(d, 10)   -- +52 55...
           else d
         end
  from (select regexp_replace(coalesce(p, ''), '\D', '', 'g') as d) x
$$;

create table public.customers (
  id             uuid primary key default gen_random_uuid(),
  name           text not null check (char_length(trim(name)) between 1 and 120),
  phone          text not null unique check (phone ~ '^\d{10,15}$'),
  notes          text not null default '' check (char_length(notes) <= 300),
  orders_count   integer not null default 0 check (orders_count >= 0),
  last_order_at  timestamptz,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index customers_recent_idx on public.customers (last_order_at desc nulls last);
create trigger customers_touch before update on public.customers for each row execute function private.touch_updated_at();

alter table public.orders add column customer_id uuid references public.customers (id) on delete set null;
create index orders_customer_idx on public.orders (customer_id);

-- -----------------------------------------------------------------------------
-- Alta/liga automática al crear una nota
-- -----------------------------------------------------------------------------
create function private.link_order_customer() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.customer_phone := private.normalize_phone(new.customer_phone);
  if new.customer_phone ~ '^\d{10,15}$' then
    insert into public.customers (name, phone, orders_count, last_order_at)
    values (left(trim(new.customer_name), 120), new.customer_phone, 1, now())
    on conflict (phone) do update
      set orders_count = public.customers.orders_count + 1, last_order_at = now()
    returning id into new.customer_id;
  end if;
  return new;
end $$;
create trigger orders_link_customer before insert on public.orders
  for each row execute function private.link_order_customer();

create function private.unlink_order_customer() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.customer_id is not null then
    update public.customers set orders_count = greatest(orders_count - 1, 0) where id = old.customer_id;
  end if;
  return null;
end $$;
create trigger orders_unlink_customer after delete on public.orders
  for each row execute function private.unlink_order_customer();

-- Notas existentes: crear sus clientes y ligarlas.
insert into public.customers (name, phone, orders_count, last_order_at)
select distinct on (p) left(trim(customer_name), 120), p, count(*) over (partition by p), max(created_at) over (partition by p)
from (select *, private.normalize_phone(customer_phone) as p from public.orders) o
where p ~ '^\d{10,15}$'
order by p, created_at desc
on conflict (phone) do nothing;
update public.orders o set customer_id = c.id, customer_phone = c.phone
from public.customers c where c.phone = private.normalize_phone(o.customer_phone) and o.customer_id is null;

-- -----------------------------------------------------------------------------
-- RPC: Administrador / Propietario
-- -----------------------------------------------------------------------------
create function public.save_customer(p_id uuid, p_name text, p_phone text, p_notes text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid; v_name text := trim(coalesce(p_name, ''));
  v_phone text := private.normalize_phone(p_phone);
begin
  if not private.is_admin() then raise exception 'No autorizado' using errcode = '42501'; end if;
  if char_length(v_name) not between 1 and 120 then raise exception 'Escribe el nombre del cliente' using errcode = '22023'; end if;
  if v_phone !~ '^\d{10,15}$' then raise exception 'El teléfono debe tener 10 dígitos (o lada internacional)' using errcode = '22023'; end if;

  begin
    if p_id is null then
      insert into public.customers (name, phone, notes) values (v_name, v_phone, left(trim(coalesce(p_notes, '')), 300))
      returning id into v_id;
      perform private.audit('Cliente agregado', null, v_name);
    else
      update public.customers set name = v_name, phone = v_phone, notes = left(trim(coalesce(p_notes, '')), 300)
      where id = p_id returning id into v_id;
      if v_id is null then raise exception 'Cliente no encontrado' using errcode = '22023'; end if;
      perform private.audit('Cliente editado', null, v_name);
    end if;
  exception when unique_violation then
    raise exception 'Ya existe un cliente con ese teléfono' using errcode = '23505';
  end;
  return v_id;
end $$;

create function public.delete_customer(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_name text;
begin
  if not private.is_admin() then raise exception 'No autorizado' using errcode = '42501'; end if;
  delete from public.customers where id = p_id returning name into v_name;
  if v_name is not null then perform private.audit('Cliente eliminado', null, v_name); end if;
end $$;

-- Importación masiva (p. ej. contactos .vcf). No sobrescribe clientes existentes:
-- los nombres que ya editaste en la app se respetan.
create function public.import_customers(p_rows jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_total integer; v_valid integer; v_inserted integer;
begin
  if not private.is_admin() then raise exception 'No autorizado' using errcode = '42501'; end if;
  if jsonb_typeof(p_rows) <> 'array' then raise exception 'Formato inválido' using errcode = '22023'; end if;
  v_total := jsonb_array_length(p_rows);
  if v_total > 5000 then raise exception 'Máximo 5,000 contactos por importación' using errcode = '22023'; end if;

  with src as (
    select distinct on (phone) name, phone
    from (
      select left(trim(coalesce(r ->> 'name', '')), 120) as name, private.normalize_phone(r ->> 'phone') as phone
      from jsonb_array_elements(p_rows) r
    ) s
    where name <> '' and phone ~ '^\d{10,15}$'
    order by phone
  ), ins as (
    insert into public.customers (name, phone) select name, phone from src on conflict (phone) do nothing returning 1
  )
  select (select count(*) from src), (select count(*) from ins) into v_valid, v_inserted;

  perform private.audit('Clientes importados', null, v_inserted || ' nuevos · ' || (v_valid - v_inserted) || ' ya existían');
  return jsonb_build_object('inserted', v_inserted, 'existing', v_valid - v_inserted, 'skipped', v_total - v_valid);
end $$;

-- -----------------------------------------------------------------------------
-- RLS y permisos
-- -----------------------------------------------------------------------------
alter table public.customers enable row level security;
revoke all on public.customers from anon, authenticated;
grant select on public.customers to authenticated;
create policy customers_staff_read on public.customers for select to authenticated using ((select private.is_staff()));

revoke execute on function private.normalize_phone(text), private.link_order_customer(), private.unlink_order_customer() from public;
revoke all on function public.save_customer(uuid, text, text, text), public.delete_customer(uuid), public.import_customers(jsonb) from public, anon;
grant execute on function public.save_customer(uuid, text, text, text), public.delete_customer(uuid), public.import_customers(jsonb) to authenticated;
