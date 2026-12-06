# Respaldos de la base de datos

Cada día a las 03:00 (Ciudad de México) el flujo **Respaldo diario de la BD**
(`.github/workflows/backup.yml`) copia la base de datos de producción:

- `roles.sql`: roles de Postgres
- `schema.sql`: tablas, funciones, reglas de seguridad (incluye el esquema `private`)
- `data.sql`: todos los datos

Los tres archivos se comprimen y se **cifran con AES-256** usando una frase secreta.
El resultado se guarda como *artifact* del flujo durante **90 días**.

> El repositorio es público: los artifacts los puede descargar cualquiera con cuenta de GitHub.
> Por eso el respaldo siempre va cifrado. **Sin la frase secreta no se puede abrir.**
> Guarda la frase en tu gestor de contraseñas: si se pierde, los respaldos no sirven.

## Configuración (una sola vez)

En GitHub: **Settings → Secrets and variables → Actions → New repository secret**.

| Secreto | Valor |
|---|---|
| `SUPABASE_DB_URL` | Supabase → **Connect** → *Session pooler* (no «Direct», los servidores de GitHub no tienen IPv6). Reemplaza `[YOUR-PASSWORD]` por la contraseña de la BD. |
| `BACKUP_PASSPHRASE` | Una frase larga que solo tú conozcas (p. ej. 5–6 palabras al azar). |

Para probarlo: **Actions → Respaldo diario de la BD → Run workflow**.

## Descargar un respaldo

**Actions → Respaldo diario de la BD →** elige el día **→ Artifacts →** descarga `burbuclean-AAAA-MM-DD`.
O desde la terminal:

```sh
gh run list --workflow backup.yml
gh run download <id-de-la-ejecución>
```

## Descifrar

```sh
gpg --decrypt burbuclean-AAAA-MM-DD.tar.gz.gpg > respaldo.tar.gz   # pide la frase
tar -xzf respaldo.tar.gz                                          # crea la carpeta respaldo/
```

En Windows, `gpg` viene con Git Bash.

## Restaurar

Restaura en un proyecto **nuevo** de Supabase (no encima del que falló) y verifica antes de cambiar la app:

```sh
psql "<url-del-proyecto-nuevo>" \
  --single-transaction --variable ON_ERROR_STOP=1 \
  --file respaldo/roles.sql --file respaldo/schema.sql \
  --command 'SET session_replication_role = replica' \
  --file respaldo/data.sql
```

Luego vuelve a desplegar la función `staff-auth`, actualiza `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY`
y vincula de nuevo los dispositivos si cambió el dominio.
