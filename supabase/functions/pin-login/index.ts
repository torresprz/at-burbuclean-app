// pin-login: valida el PIN de personal y entrega una sesión de Supabase Auth con rol.
//
// Flujo:
//   1. La BD (staff_pin_login_check) compara el PIN con su hash bcrypt y aplica
//      bloqueo por intentos fallidos (por IP y global).
//   2. Si es válido, se asegura que exista el usuario técnico del rol con
//      app_metadata.staff_role (solo el servidor puede escribir app_metadata).
//   3. Se rota su contraseña a un valor aleatorio de un solo uso y se inicia
//      sesión con ella; el navegador recibe solo access/refresh tokens.
//
// Es un endpoint público (verify_jwt = false): la protección es el PIN + bloqueo.
import "@supabase/functions-js/edge-runtime.d.ts";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

type StaffRole = "employee" | "admin";

const ALLOWED_ORIGINS = new Set(
  (Deno.env.get("ALLOWED_ORIGINS") ?? "https://torresprz.github.io,http://localhost:5173,http://127.0.0.1:5173")
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean),
);

function corsHeaders(origin: string | null): HeadersInit {
  const allow = origin && ALLOWED_ORIGINS.has(origin) ? origin : "";
  return {
    "Access-Control-Allow-Origin": allow,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}

function firstKey(jsonEnv: string, legacyEnv: string): string {
  const raw = Deno.env.get(jsonEnv);
  if (raw) {
    try {
      const values = Object.values(JSON.parse(raw) as Record<string, string>);
      if (values[0]) return values[0];
    } catch { /* usa la variable legacy */ }
  }
  const legacy = Deno.env.get(legacyEnv);
  if (!legacy) throw new Error(`Falta la variable ${jsonEnv}/${legacyEnv}`);
  return legacy;
}

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SECRET_KEY = firstKey("SUPABASE_SECRET_KEYS", "SUPABASE_SERVICE_ROLE_KEY");
const PUBLIC_KEY = firstKey("SUPABASE_PUBLISHABLE_KEYS", "SUPABASE_ANON_KEY");
const clientOpts = { auth: { persistSession: false, autoRefreshToken: false } };

const staffEmail = (role: StaffRole) => `${role}@staff.burbuclean.invalid`;

function randomPassword(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes)).replace(/[^A-Za-z0-9]/g, "") + "Aa1!";
}

async function ensureStaffUser(admin: SupabaseClient, role: StaffRole, password: string): Promise<void> {
  const email = staffEmail(role);
  const app_metadata = { staff_role: role };

  const created = await admin.auth.admin.createUser({ email, password, email_confirm: true, app_metadata });
  if (!created.error) return;

  const { data, error } = await admin.auth.admin.listUsers({ page: 1, perPage: 50 });
  if (error) throw error;
  const user = data.users.find((u) => u.email === email);
  if (!user) throw created.error;

  const updated = await admin.auth.admin.updateUserById(user.id, { password, app_metadata });
  if (updated.error) throw updated.error;
}

function json(body: unknown, status: number, origin: string | null): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(origin), "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  const origin = req.headers.get("origin");
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders(origin) });
  if (req.method !== "POST") return json({ error: "Método no permitido" }, 405, origin);
  if (origin && !ALLOWED_ORIGINS.has(origin)) return json({ error: "Origen no permitido" }, 403, origin);

  let role: StaffRole;
  let pin: string;
  try {
    const body = await req.json();
    role = body?.role;
    pin = String(body?.pin ?? "");
    if ((role !== "employee" && role !== "admin") || !/^\d{4}$/.test(pin)) throw new Error();
  } catch {
    return json({ error: "Solicitud inválida" }, 400, origin);
  }

  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "unknown";
  const admin = createClient(SUPABASE_URL, SECRET_KEY, clientOpts);

  try {
    const { data: result, error } = await admin.rpc("staff_pin_login_check", { p_role: role, p_pin: pin, p_ip: ip });
    if (error) throw error;
    if (result === "locked") return json({ error: "Demasiados intentos. Espera 15 minutos." }, 429, origin);
    if (result !== "ok") return json({ error: "PIN incorrecto" }, 401, origin);

    const password = randomPassword();
    await ensureStaffUser(admin, role, password);

    const auth = createClient(SUPABASE_URL, PUBLIC_KEY, clientOpts);
    const { data, error: signInError } = await auth.auth.signInWithPassword({ email: staffEmail(role), password });
    if (signInError || !data.session) throw signInError ?? new Error("Sin sesión");

    return json({
      access_token: data.session.access_token,
      refresh_token: data.session.refresh_token,
    }, 200, origin);
  } catch (err) {
    console.error("pin-login error", err);
    return json({ error: "No se pudo iniciar sesión. Intenta de nuevo." }, 500, origin);
  }
});
