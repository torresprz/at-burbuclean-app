# BurbuClean — Notas digitales y seguimiento en vivo

App móvil para la lavandería BurbuClean. Tiene tres roles:

- **Cliente:** consulta su pedido con folio + clave, ve el avance en vivo y descarga su nota en PNG.
- **Empleado:** crea notas desde el catálogo (kilos con decimales), mueve etapas, registra pagos y avisa por WhatsApp.
- **Administrador:** todo lo anterior, más el resumen de ingresos, la bitácora, eliminar pedidos y editar precios.
- **Propietario:** todo, más los datos del negocio y el banco, el catálogo original y los **accesos** (personas, dispositivos, PIN y códigos de recuperación).

## Tecnologías

| Capa | Herramientas |
|---|---|
| Frontend | React 19 · TypeScript (strict) · Vite · React Router (HashRouter) · TanStack Query · Zod |
| Backend | Supabase: Postgres + RLS, funciones RPC, Realtime y Auth |
| Acceso del personal | Passkeys (WebAuthn, SimpleWebAuthn) en la Edge Function `staff-auth` (Deno) |
| Calidad | ESLint (typescript-eslint) · Vitest · GitHub Actions |
| Hosting | GitHub Pages (el deploy solo corre desde `main`) |

## Arquitectura y seguridad

```
Navegador ──(clave publicable)──► PostgREST ──► RPC (security definer) ──► tablas con RLS
    │                                                    ▲
    └──► Edge Function staff-auth ─(service role)────────┘
             valida passkey (Face ID / código del iPhone) → sesión de Supabase Auth
```

- **Los importes se calculan en el servidor.** El navegador solo manda `service_id` y la cantidad, y `create_order` saca los precios del catálogo. El cálculo en pantalla (`src/lib/pricing.ts`) es solo una vista previa y aplica la misma regla.
- **Passkeys:** cada persona entra con una llave guardada en el chip de seguridad de su dispositivo. Para vincular un dispositivo, el Propietario genera un QR de un solo uso que vence en 10 minutos. Los retos WebAuthn son de un solo uso, y el `rpID` sale de la lista de orígenes permitidos.
- **El rol vive en la BD, no en el JWT.** Cada sesión queda registrada en `private.staff_sessions`, y RLS y las RPC leen el rol de ahí. Por eso revocar un dispositivo o desactivar a una persona corta su acceso al instante.
- **PIN temporal y recuperación:** los PINs y los códigos de recuperación se guardan con bcrypt en el esquema `private` y tienen bloqueo por intentos. El PIN solo se puede desactivar desde una sesión iniciada con passkey, para que el Propietario no se quede fuera.
- **Rastreo público** (`track_order`): solo regresa la nota de ese folio + clave, sin notas internas, y limita los intentos fallidos por IP.
- **Auditoría:** la bitácora (`audit_log`) la escriben la base de datos y los triggers, no el cliente.
- **Cambios del esquema:** todos viven en `supabase/migrations`.

## Desarrollo local

```bash
cp .env.example .env.local   # URL y clave publicable de tu proyecto
npm install
npm run dev
```

| Script | Qué hace |
|---|---|
| `npm run lint` | ESLint |
| `npm run typecheck` | `tsc -b` |
| `npm test` | Pruebas unitarias (Vitest) |
| `npm run build` | Build de producción en `dist/` |

## Base de datos y Edge Functions

```bash
npx supabase login
npx supabase link <project-ref>
npx supabase db push --dry-run                    # revisa qué migraciones se aplicarían
npx supabase db push
npx supabase functions deploy staff-auth --no-verify-jwt
npx supabase functions deploy daily-alerts --no-verify-jwt
```

`staff-auth` es pública a propósito (`verify_jwt = false`). La protegen WebAuthn y el bloqueo por intentos, y solo acepta los orígenes de `ALLOWED_ORIGINS`.

`daily-alerts` manda cada mañana el resumen push de órdenes atrasadas y ropa sin recoger (7, 15, 30, 45 y 60 días). La programa pg_cron dentro de Supabase a las 9:00 (migración `alerts_cron`). También es pública, pero la BD solo entrega el resumen una vez al día. Necesita los secretos `VAPID_PUBLIC_KEY` y `VAPID_PRIVATE_KEY` (`npx supabase secrets set`); la llave pública también va en `src/lib/push.ts`.

**Primer arranque:**
1. Entra con el PIN temporal del Propietario (te lo da quien instaló la app; cámbialo en **Ajustes → Accesos**).
2. Ve a **Ajustes → Accesos → Vincular este dispositivo**.
3. Sal y vuelve a entrar con Face ID.
4. Vincula a las demás personas con su QR.
5. Desactiva el PIN.

## Respaldos

El workflow **Respaldo diario de la BD** (`.github/workflows/backup.yml`) corre todos los días a las 3:00 a. m. (CDMX). Vuelca el esquema y los datos, copia las fotos de las órdenes, los cifra con AES-256 y los guarda 90 días como artefacto de Actions. El repositorio es público, así que el archivo sin la frase no sirve de nada.

Secretos del repositorio:
- `SUPABASE_DB_URL`: cadena de conexión de Supabase (**Connect → Session pooler**), con la contraseña de la BD.
- `BACKUP_PASSPHRASE`: frase para cifrar. **Guárdala fuera de GitHub** (gestor de contraseñas): sin ella no se puede abrir ningún respaldo.

Para restaurar:

```bash
gh run download <run-id> -n respaldo-AAAA-MM-DD
gpg -d respaldo-AAAA-MM-DD.tar.gz.gpg | tar xzf -
psql "<url de la BD nueva>" -f respaldo/esquema.sql -f respaldo/datos.sql
```

Las fotos vienen en `respaldo/fotos/<orden>/<archivo>.jpg`; súbelas al bucket `order-photos` con la misma ruta. El día 1 de cada mes y al correrlo a mano se copian todas; los demás días, solo las de los últimos 7 días. Para tenerlas todas, junta la última copia completa con las diarias posteriores.

GitHub pausa los workflows programados de repositorios públicos tras 60 días sin commits; si eso pasa, actívalo de nuevo desde Actions.

## Estructura

```
src/
  app/         router, layouts y guardas de rol
  auth/        sesión de personal (passkey → Supabase Auth; rol desde la BD)
  data/        consultas y mutaciones (TanStack Query + Realtime)
  lib/         dominio, formato, precios, WhatsApp, generador PNG
  components/  UI compartida (hojas, recibo, toasts, íconos)
  pages/       pantallas
  styles/      sistema de diseño
supabase/
  migrations/  esquema, RLS, RPC y datos iniciales
  functions/   staff-auth
```
