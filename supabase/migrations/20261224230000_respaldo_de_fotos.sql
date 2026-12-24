-- Permiso temporal para que el respaldo diario descargue las fotos sin usar la llave secreta de Supabase.
-- El respaldo, que ya se conecta a la BD, guarda aquí la huella de una clave al azar que vence en minutos
-- y la manda en el encabezado x-backup-token. Solo permite leer las fotos.
create table private.backup_tokens (
  hash       text primary key,
  expires_at timestamptz not null
);
alter table private.backup_tokens enable row level security;
revoke all on private.backup_tokens from public, anon, authenticated;

create function private.is_photo_backup() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from private.backup_tokens
     where expires_at > now()
       and hash = encode(sha256(convert_to(nullif(current_setting('request.headers', true), '')::json ->> 'x-backup-token', 'UTF8')), 'hex'))
$$;
revoke all on function private.is_photo_backup() from public;
grant execute on function private.is_photo_backup() to anon;

create policy order_photos_backup on storage.objects for select to anon
  using (bucket_id = 'order-photos' and (select private.is_photo_backup()));
