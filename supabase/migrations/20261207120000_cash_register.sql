-- Caja del local.
--   Una caja por día para todo el local (hora de Ciudad de México). Cualquier empleado la abre
--   con el fondo que deja, anota gastos y retiros durante el día y hace el corte al final:
--     esperado = fondo + cobros en efectivo del día − gastos − retiros
--   Al cortar se guarda lo contado y la diferencia. Los movimientos no se borran: el
--   administrador los anula. Si se olvida el corte, la caja sigue abierta hasta cortarla.

create type public.cash_movement_kind as enum ('gasto', 'retiro');

create table public.cash_sessions (
  id               uuid primary key default gen_random_uuid(),
  business_date    date not null unique,
  opening_amount   numeric(10,2) not null check (opening_amount >= 0),
  opened_at        timestamptz not null default now(),
  opened_by_member uuid references private.staff_members (id) on delete set null,
  opened_by_name   text not null default '',
  closed_at        timestamptz,
  closed_by_member uuid references private.staff_members (id) on delete set null,
  closed_by_name   text not null default '',
  cash_sales       numeric(10,2),
  cash_out         numeric(10,2),
  expected_amount  numeric(10,2),
  counted_amount   numeric(10,2) check (counted_amount >= 0),
  difference       numeric(10,2),
  notes            text not null default ''
);

create table public.cash_movements (
  id                uuid primary key default gen_random_uuid(),
  session_id        uuid not null references public.cash_sessions (id) on delete cascade,
  kind              public.cash_movement_kind not null,
  amount            numeric(10,2) not null check (amount > 0),
  reason            text not null default '',
  created_at        timestamptz not null default now(),
  created_by_member uuid references private.staff_members (id) on delete set null,
  created_by_name   text not null default '',
  voided_at         timestamptz,
  voided_by_name    text not null default ''
);
create index cash_movements_session_idx on public.cash_movements (session_id);

alter table public.cash_sessions enable row level security;
alter table public.cash_movements enable row level security;
revoke all on public.cash_sessions, public.cash_movements from anon, authenticated;
grant select on public.cash_sessions, public.cash_movements to authenticated;
create policy cash_sessions_staff_read on public.cash_sessions for select to authenticated using ((select private.is_staff()));
create policy cash_movements_staff_read on public.cash_movements for select to authenticated using ((select private.is_staff()));

-- -----------------------------------------------------------------------------
-- Ayudas
-- -----------------------------------------------------------------------------
create function private.local_today() returns date
language sql stable set search_path = '' as $$ select (now() at time zone 'America/Mexico_City')::date $$;

create function private.member_name(p_member uuid) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((select display_name from private.staff_members where id = p_member), '')
$$;

-- Cobros en efectivo vigentes del día de la caja.
create function private.cash_sales_for(p_date date) returns numeric
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(amount), 0) from public.order_payments
   where voided_at is null and method = 'efectivo'
     and (received_at at time zone 'America/Mexico_City')::date = p_date
$$;

create function private.cash_out_for(p_session uuid) returns numeric
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(amount), 0) from public.cash_movements where session_id = p_session and voided_at is null
$$;

-- Caja abierta (la más antigua sin corte, por si quedó una de otro día).
create function private.open_session() returns public.cash_sessions
language sql stable security definer set search_path = '' as $$
  select * from public.cash_sessions where closed_at is null order by business_date limit 1
$$;

-- -----------------------------------------------------------------------------
-- Estado de la caja para la pantalla Hoy
-- -----------------------------------------------------------------------------
create function public.cash_status() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_s public.cash_sessions; v_sales numeric; v_out numeric;
begin
  if not private.is_staff() then raise exception 'No autorizado' using errcode = '42501'; end if;
  v_s := private.open_session();
  if v_s.id is null then
    select * into v_s from public.cash_sessions where business_date = private.local_today();
  end if;
  if v_s.id is null then
    return jsonb_build_object('state', 'none', 'today', private.local_today());
  end if;
  v_sales := coalesce(v_s.cash_sales, private.cash_sales_for(v_s.business_date));
  v_out := coalesce(v_s.cash_out, private.cash_out_for(v_s.id));
  return jsonb_build_object(
    'state', case when v_s.closed_at is not null then 'closed' else 'open' end,
    'today', private.local_today(),
    'session', to_jsonb(v_s),
    'cash_sales', v_sales,
    'cash_out', v_out,
    'expected', coalesce(v_s.expected_amount, v_s.opening_amount + v_sales - v_out),
    'movements', coalesce((select jsonb_agg(to_jsonb(m) order by m.created_at)
                             from public.cash_movements m where m.session_id = v_s.id), '[]'::jsonb)
  );
end $$;

-- -----------------------------------------------------------------------------
-- Abrir, anotar salidas, cortar
-- -----------------------------------------------------------------------------
create function public.open_cash(p_amount numeric) returns void
language plpgsql security definer set search_path = '' as $$
declare v_amount numeric := round(coalesce(p_amount, -1), 2); v_member uuid := private.current_member_id();
begin
  if not private.is_staff() then raise exception 'No autorizado' using errcode = '42501'; end if;
  if v_amount < 0 then raise exception 'Escribe cuánto dejas en la caja' using errcode = '22023'; end if;
  if (private.open_session()).id is not null then
    raise exception 'Primero haz el corte de la caja abierta' using errcode = '22023';
  end if;
  if exists (select 1 from public.cash_sessions where business_date = private.local_today()) then
    raise exception 'La caja de hoy ya se abrió y se cortó' using errcode = '22023';
  end if;
  insert into public.cash_sessions (business_date, opening_amount, opened_by_member, opened_by_name)
  values (private.local_today(), v_amount, v_member, private.member_name(v_member));
  perform private.audit('Caja abierta', null, 'Fondo ' || private.money(v_amount));
end $$;

create function public.add_cash_movement(p_kind public.cash_movement_kind, p_amount numeric, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_s public.cash_sessions := private.open_session(); v_amount numeric := round(coalesce(p_amount, 0), 2);
        v_reason text := trim(coalesce(p_reason, '')); v_member uuid := private.current_member_id();
begin
  if not private.is_staff() then raise exception 'No autorizado' using errcode = '42501'; end if;
  if p_kind is null then raise exception 'Elige si es gasto o retiro' using errcode = '22023'; end if;
  if v_s.id is null then raise exception 'Primero abre la caja' using errcode = '22023'; end if;
  if v_amount <= 0 then raise exception 'Escribe el monto' using errcode = '22023'; end if;
  if v_reason = '' then raise exception 'Escribe el motivo' using errcode = '22023'; end if;
  insert into public.cash_movements (session_id, kind, amount, reason, created_by_member, created_by_name)
  values (v_s.id, p_kind, v_amount, left(v_reason, 120), v_member, private.member_name(v_member));
  perform private.audit(case p_kind when 'gasto' then 'Gasto de caja' else 'Retiro de caja' end, null,
                        private.money(v_amount) || ' · ' || left(v_reason, 120));
end $$;

create function public.void_cash_movement(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_m public.cash_movements;
begin
  if not private.is_admin() then raise exception 'Solo el administrador puede anular movimientos' using errcode = '42501'; end if;
  update public.cash_movements m
     set voided_at = now(), voided_by_name = private.member_name(private.current_member_id())
   where m.id = p_id and m.voided_at is null
     and exists (select 1 from public.cash_sessions s where s.id = m.session_id and s.closed_at is null)
   returning * into v_m;
  if v_m.id is null then raise exception 'El movimiento no existe, ya estaba anulado o la caja ya se cortó' using errcode = '22023'; end if;
  perform private.audit('Movimiento de caja anulado', null, private.money(v_m.amount) || ' · ' || v_m.reason);
end $$;

create function public.close_cash(p_counted numeric, p_notes text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_s public.cash_sessions; v_counted numeric := round(coalesce(p_counted, -1), 2);
        v_sales numeric; v_out numeric; v_expected numeric; v_member uuid := private.current_member_id();
begin
  if not private.is_staff() then raise exception 'No autorizado' using errcode = '42501'; end if;
  if v_counted < 0 then raise exception 'Escribe cuánto hay en la caja' using errcode = '22023'; end if;
  select * into v_s from public.cash_sessions where closed_at is null order by business_date limit 1 for update;
  if v_s.id is null then raise exception 'No hay caja abierta' using errcode = '22023'; end if;
  v_sales := private.cash_sales_for(v_s.business_date);
  v_out := private.cash_out_for(v_s.id);
  v_expected := v_s.opening_amount + v_sales - v_out;
  update public.cash_sessions
     set closed_at = now(), closed_by_member = v_member, closed_by_name = private.member_name(v_member),
         cash_sales = v_sales, cash_out = v_out, expected_amount = v_expected,
         counted_amount = v_counted, difference = v_counted - v_expected, notes = left(trim(coalesce(p_notes, '')), 300)
   where id = v_s.id;
  perform private.audit('Corte de caja', null,
    'Esperado ' || private.money(v_expected) || ' · Contado ' || private.money(v_counted) ||
    ' · Diferencia ' || private.money(v_counted - v_expected));
  return jsonb_build_object('expected', v_expected, 'counted', v_counted, 'difference', v_counted - v_expected);
end $$;

revoke all on function private.local_today(), private.member_name(uuid), private.cash_sales_for(date),
                       private.cash_out_for(uuid), private.open_session() from public;
revoke all on function public.cash_status(), public.open_cash(numeric),
                       public.add_cash_movement(public.cash_movement_kind, numeric, text),
                       public.void_cash_movement(uuid), public.close_cash(numeric, text) from public, anon;
grant execute on function public.cash_status(), public.open_cash(numeric),
                          public.add_cash_movement(public.cash_movement_kind, numeric, text),
                          public.void_cash_movement(uuid), public.close_cash(numeric, text) to authenticated;
