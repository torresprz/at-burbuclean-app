-- Errores de la app: cuando algo truena en el celular de un empleado, se guarda aquí para
-- que el administrador lo vea en Resumen. Se guardan 30 días y máximo 30 por persona por hora.
create table public.client_errors (
  id         bigint generated always as identity primary key,
  at         timestamptz not null default now(),
  member_id  uuid references private.staff_members (id) on delete set null,
  actor_name text not null default '',
  message    text not null,
  stack      text not null default '',
  url        text not null default '',
  version    text not null default '',
  user_agent text not null default ''
);
create index client_errors_at_idx on public.client_errors (at desc);
create index client_errors_member_at_idx on public.client_errors (member_id, at desc);

alter table public.client_errors enable row level security;
revoke all on public.client_errors from anon, authenticated;
grant select on public.client_errors to authenticated;
create policy client_errors_admin_read on public.client_errors for select to authenticated using ((select private.is_admin()));

create function public.log_client_error(p_message text, p_stack text, p_url text, p_version text, p_user_agent text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_member uuid := private.current_member_id();
begin
  if not private.is_staff() then return; end if;
  if trim(coalesce(p_message, '')) = '' then return; end if;
  if (select count(*) from public.client_errors
       where member_id is not distinct from v_member and at > now() - interval '1 hour') >= 30 then
    return;
  end if;
  delete from public.client_errors where at < now() - interval '30 days';
  insert into public.client_errors (member_id, actor_name, message, stack, url, version, user_agent)
  values (v_member, private.member_name(v_member), left(trim(p_message), 500), left(coalesce(p_stack, ''), 4000),
          left(coalesce(p_url, ''), 300), left(coalesce(p_version, ''), 60), left(coalesce(p_user_agent, ''), 300));
end $$;

revoke all on function public.log_client_error(text, text, text, text, text) from public, anon;
grant execute on function public.log_client_error(text, text, text, text, text) to authenticated;
