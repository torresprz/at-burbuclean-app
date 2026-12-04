# Burbuclean — Notas digitales y seguimiento en vivo

App móvil para la lavandería Burbuclean. Tiene tres roles:

- **Cliente:** consulta su pedido con folio + clave, ve el avance en vivo y descarga su nota en PNG.
- **Empleado:** crea notas desde el catálogo (kilos con decimales), mueve etapas, registra pagos y avisa por WhatsApp.
- **Administrador:** todo lo anterior, más el resumen de ingresos, la bitácora de auditoría, el catálogo, los datos del negocio y los PINs.

## Tecnologías

| Capa | Herramientas |
|---|---|
| Frontend | React 19 · TypeScript (strict) · Vite · React Router (HashRouter) · TanStack Query · Zod |
| Backend | Supabase: Postgres + RLS, funciones RPC, Realtime y Auth |
| Login con PIN | Edge Function `pin-login` (Deno) |
| Calidad | ESLint (typescript-eslint) · Vitest · GitHub Actions |
| Hosting | GitHub Pages (el deploy solo corre desde `main`) |

## Arquitectura y seguridad

```
Navegador ──(clave publicable)──► PostgREST ──► RPC (security definer) ──► tablas con RLS
    │                                                    ▲
    └──► Edge Function pin-login ──(service role)────────┘
             valida PIN (bcrypt + bloqueo) → entrega sesión de Supabase Auth con rol
```

- **Los importes se calculan en el servidor.** El navegador solo manda `service_id` y la cantidad, y `create_order` saca los precios del catálogo. El cálculo en pantalla (`src/lib/pricing.ts`) es solo una vista previa y aplica la misma regla.
- **El rol viene del JWT.** Va en `app_metadata.staff_role`, que solo puede escribir el servidor. Las políticas RLS y las RPC lo validan, así que esconder un botón no es la única protección.
- **PINs:** se guardan con hash bcrypt en el esquema `private`, que la API no expone. Después de 5 intentos fallidos por IP, o 30 en total, el acceso se bloquea 15 minutos.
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
npx supabase functions deploy pin-login --no-verify-jwt
```

`pin-login` es pública a propósito (`verify_jwt = false`): la protegen el PIN y el bloqueo por intentos, y solo acepta los orígenes de `ALLOWED_ORIGINS`.

**PINs iniciales:** Empleado `1234` · Administrador `2026`. La app muestra un aviso hasta que el administrador los cambie en **Ajustes → Seguridad**.

## Estructura

```
src/
  app/         router, layouts y guardas de rol
  auth/        sesión de personal (PIN → Supabase Auth)
  data/        consultas y mutaciones (TanStack Query + Realtime)
  lib/         dominio, formato, precios, WhatsApp, generador PNG
  components/  UI compartida (hojas, recibo, toasts, íconos)
  pages/       pantallas
  styles/      sistema de diseño
supabase/
  migrations/  esquema, RLS, RPC y datos iniciales
  functions/   pin-login
```
