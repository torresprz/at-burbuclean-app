-- Fotos de las órdenes: solo las ve el personal, hasta 6 por orden, y se borran un año después de
-- la entrega (o de la cancelación). El archivo vive en un bucket privado; la tabla guarda quién la tomó.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('order-photos', 'order-photos', false, 2097152, array['image/jpeg'])
on conflict (id) do nothing;

create table public.order_photos (
  id                uuid primary key default gen_random_uuid(),
  order_id          uuid not null references public.orders (id) on delete cascade,
  path              text not null unique,
  created_at        timestamptz not null default now(),
  created_by_member uuid references private.staff_members (id) on delete set null,
  created_by_name   text not null default ''
);
create index order_photos_order_idx on public.order_photos (order_id);
alter table public.order_photos enable row level security;
revoke all on public.order_photos from anon, authenticated;
grant select on public.order_photos to authenticated;
create policy order_photos_staff_read on public.order_photos for select to authenticated using ((select private.is_staff()));

-- Archivos: el personal los ve y los sube a la carpeta de una orden vigente. Borra solo el administrador;
-- un empleado puede quitar únicamente lo que no llegó a registrarse (una subida a medias).
create policy order_photos_read on storage.objects for select to authenticated
  using (bucket_id = 'order-photos' and (select private.is_staff()));
create policy order_photos_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'order-photos' and (select private.is_staff())
    and exists (select 1 from public.orders o where o.id::text = split_part(objects.name, '/', 1) and o.cancelled_at is null));
create policy order_photos_remove on storage.objects for delete to authenticated
  using (bucket_id = 'order-photos' and ((select private.is_admin())
    or ((select private.is_staff()) and not exists (select 1 from public.order_photos p where p.path = objects.name))));

create function public.add_order_photo(p_order_id uuid, p_path text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_o public.orders; v_member uuid := private.current_member_id();
begin
  if not private.is_staff() then raise exception 'No autorizado' using errcode = '42501'; end if;
  select * into v_o from public.orders where id = p_order_id for update;
  if v_o.id is null then raise exception 'Orden no encontrada' using errcode = '22023'; end if;
  if v_o.cancelled_at is not null then raise exception 'La orden está cancelada' using errcode = '22023'; end if;
  if (select count(*) from public.order_photos where order_id = p_order_id) >= 6 then
    raise exception 'La orden ya tiene 6 fotos' using errcode = '22023';
  end if;
  if coalesce(p_path, '') !~ ('^' || p_order_id || '/[0-9a-f-]{36}\.jpg$')
     or not exists (select 1 from storage.objects where bucket_id = 'order-photos' and name = p_path) then
    raise exception 'La foto no se subió. Intenta de nuevo.' using errcode = '22023';
  end if;
  insert into public.order_photos (order_id, path, created_by_member, created_by_name)
  values (p_order_id, p_path, v_member, private.member_name(v_member));
end $$;

-- La app borra primero el archivo y después el registro.
create function public.delete_order_photo(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_order uuid;
begin
  if not private.is_admin() then raise exception 'Solo el administrador puede eliminar fotos' using errcode = '42501'; end if;
  delete from public.order_photos where id = p_id returning order_id into v_order;
  if v_order is null then raise exception 'La foto ya no existe' using errcode = '22023'; end if;
  perform private.audit('Foto eliminada', (select folio from public.orders where id = v_order), '');
end $$;

-- Fotos vencidas: un año después de la entrega o de la cancelación.
create function private.expired_order_photos() returns setof public.order_photos
language sql stable security definer set search_path = '' as $$
  select p.* from public.order_photos p join public.orders o on o.id = p.order_id
   where coalesce(o.cancelled_at,
                  case when o.status = 'entregado' then
                    (select max(e.at) from public.order_status_events e where e.order_id = o.id and e.status = 'entregado') end)
         < now() - interval '1 year'
$$;

create function public.expired_photo_paths() returns setof text
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'No autorizado' using errcode = '42501'; end if;
  return query select path from private.expired_order_photos() order by created_at limit 100;
end $$;

-- Olvida las vencidas cuyo archivo ya se borró.
create function public.forget_expired_photos() returns integer
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  if not private.is_admin() then raise exception 'No autorizado' using errcode = '42501'; end if;
  delete from public.order_photos p using private.expired_order_photos() x
   where p.id = x.id and not exists (select 1 from storage.objects s where s.bucket_id = 'order-photos' and s.name = p.path);
  get diagnostics n = row_count;
  if n > 0 then perform private.audit('Fotos vencidas eliminadas', null, n || ' de órdenes con más de un año'); end if;
  return n;
end $$;

revoke all on function private.expired_order_photos() from public;
revoke all on function public.add_order_photo(uuid, text), public.delete_order_photo(uuid),
                       public.expired_photo_paths(), public.forget_expired_photos() from public, anon;
grant execute on function public.add_order_photo(uuid, text), public.delete_order_photo(uuid),
                          public.expired_photo_paths(), public.forget_expired_photos() to authenticated;
