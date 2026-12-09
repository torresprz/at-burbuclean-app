// staff-auth: acceso del personal.
//
// Acciones (POST { action, ... }):
//   login-options   → reto WebAuthn para entrar con passkey (sin usuario: la passkey dice quién es)
//   login-verify    → valida la firma de la passkey y entrega sesión
//   enroll-options  → con el token del QR, reto para registrar la passkey de ese dispositivo
//   enroll-verify   → guarda la passkey (consume el token) y entrega sesión
//   pin             → PIN compartido temporal (la BD lo rechaza si el Propietario lo desactivó)
//   recovery        → código de recuperación de un solo uso
//
// Sesión: cada persona tiene un usuario técnico de Supabase Auth. Tras validar, se rota su
// contraseña a un valor aleatorio, se inicia sesión y se registra el session_id en
// private.staff_sessions; el rol se lee de la BD en cada consulta (RLS), no del JWT.
//
// Endpoint público (verify_jwt = false): lo protegen WebAuthn, el bloqueo por intentos,
// los retos de un solo uso y la lista de orígenes permitidos (que también fija el rpID).
import "@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "@supabase/supabase-js";
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from "@simplewebauthn/server";
import { isoBase64URL } from "@simplewebauthn/server/helpers";

const ALLOWED_ORIGINS = new Set(
  (Deno.env.get("ALLOWED_ORIGINS") ?? "https://torresprz.github.io,http://localhost:5173,http://127.0.0.1:5173")
    .split(",").map((o) => o.trim()).filter(Boolean),
);
const RP_NAME = "Burbuclean";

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
const db = createClient(SUPABASE_URL, SECRET_KEY, clientOpts);

class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

function corsHeaders(origin: string | null): HeadersInit {
  return {
    "Access-Control-Allow-Origin": origin && ALLOWED_ORIGINS.has(origin) ? origin : "",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}

function json(body: unknown, status: number, origin: string | null): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders(origin), "Content-Type": "application/json" } });
}

async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await db.rpc(fn, args);
  if (error) throw error;
  return data as T;
}

async function guardRate(kind: string, ip: string) {
  if (await rpc<boolean>("svc_rate_check", { p_kind: kind, p_ip: ip })) {
    throw new HttpError(429, "Demasiados intentos. Espera 15 minutos.");
  }
}
const recordAttempt = (kind: string, ip: string, success: boolean) =>
  rpc<null>("svc_rate_record", { p_kind: kind, p_ip: ip, p_success: success });

function randomPassword(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return isoBase64URL.fromBuffer(bytes) + "Aa1!";
}

function sessionIdFromJwt(token: string): string {
  const payload = JSON.parse(new TextDecoder().decode(isoBase64URL.toBuffer(token.split(".")[1] ?? "")));
  if (typeof payload.session_id !== "string") throw new Error("JWT sin session_id");
  return payload.session_id;
}

interface Member { id: string; display_name: string; role: string; auth_user_id: string | null }

/** Rota la contraseña del usuario técnico, inicia sesión y regresa la sesión de Supabase. */
async function signInMember(memberId: string) {
  const member = await rpc<Member | null>("svc_member", { p_member_id: memberId });
  if (!member) throw new HttpError(403, "Esta cuenta está desactivada.");

  const email = `m-${member.id}@staff.burbuclean.invalid`;
  const password = randomPassword();
  const app_metadata = { member_id: member.id };

  if (member.auth_user_id) {
    const { error } = await db.auth.admin.updateUserById(member.auth_user_id, { password, app_metadata });
    if (error) throw error;
  } else {
    const { data, error } = await db.auth.admin.createUser({ email, password, email_confirm: true, app_metadata });
    if (error || !data.user) throw error ?? new Error("No se creó el usuario");
    await rpc<null>("svc_member_link_user", { p_member_id: member.id, p_auth_user_id: data.user.id });
  }

  const anon = createClient(SUPABASE_URL, PUBLIC_KEY, clientOpts);
  const { data, error } = await anon.auth.signInWithPassword({ email, password });
  if (error || !data.session) throw error ?? new Error("Sin sesión");
  return { member, session: data.session };
}

/** Reintenta signInMember si otro inicio simultáneo de la misma persona
 *  (p. ej. el PIN compartido) rotó la contraseña o creó el usuario entre pasos. */
async function signInWithRetry(memberId: string) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await signInMember(memberId);
    } catch (err) {
      if (err instanceof HttpError || attempt >= 3) throw err;
      await new Promise((r) => setTimeout(r, 100 + Math.random() * 300));
    }
  }
}

async function issueSession(memberId: string, method: "passkey" | "pin" | "recovery", passkeyId: string | null) {
  const { member, session } = await signInWithRetry(memberId);

  await rpc<null>("svc_session_open", {
    p_session_id: sessionIdFromJwt(session.access_token),
    p_member_id: member.id, p_passkey_id: passkeyId, p_method: method,
  });
  return {
    access_token: session.access_token,
    refresh_token: session.refresh_token,
    display_name: member.display_name,
    role: member.role,
  };
}

async function takeChallenge(id: unknown, purpose: "login" | "enroll") {
  if (typeof id !== "string") throw new HttpError(400, "Solicitud inválida");
  const row = await rpc<{ challenge: string; enrollment_id: string | null } | null>("svc_challenge_take", { p_id: id, p_purpose: purpose });
  if (!row) throw new HttpError(400, "La solicitud expiró. Intenta de nuevo.");
  return row;
}

type Body = Record<string, unknown>;

async function handle(action: string, body: Body, origin: string, rpID: string, ip: string) {
  switch (action) {
    case "login-options": {
      await guardRate("passkey", ip);
      const options = await generateAuthenticationOptions({ rpID, userVerification: "required", timeout: 120_000 });
      const challengeId = await rpc<string>("svc_challenge_put", { p_purpose: "login", p_challenge: options.challenge, p_enrollment_id: null });
      return { options, challengeId };
    }

    case "login-verify": {
      await guardRate("passkey", ip);
      const { challenge } = await takeChallenge(body.challengeId, "login");
      // deno-lint-ignore no-explicit-any
      const response = body.response as any;
      const credId = typeof response?.id === "string" ? response.id : "";
      const stored = credId
        ? await rpc<{ member_id: string; public_key: string; counter: number; transports: string[] } | null>("svc_passkey_lookup", { p_credential_id: credId })
        : null;
      if (!stored) {
        await recordAttempt("passkey", ip, false);
        throw new HttpError(401, "Este dispositivo no está vinculado o fue revocado.");
      }
      let verified = false;
      let newCounter = stored.counter;
      try {
        const result = await verifyAuthenticationResponse({
          response, expectedChallenge: challenge, expectedOrigin: origin, expectedRPID: rpID,
          requireUserVerification: true,
          credential: { id: credId, publicKey: isoBase64URL.toBuffer(stored.public_key), counter: stored.counter, transports: stored.transports as never },
        });
        verified = result.verified;
        newCounter = result.authenticationInfo.newCounter;
      } catch (err) {
        console.warn("login-verify", err);
      }
      await recordAttempt("passkey", ip, verified);
      if (!verified) throw new HttpError(401, "No se pudo verificar la llave de acceso.");
      await rpc<null>("svc_passkey_touch", { p_credential_id: credId, p_counter: newCounter });
      return await issueSession(stored.member_id, "passkey", credId);
    }

    case "enroll-options": {
      await guardRate("enroll", ip);
      const token = typeof body.token === "string" ? body.token : "";
      const enrollment = token
        ? await rpc<{ enrollment_id: string; member_id: string; display_name: string; role: string; credential_ids: string[] } | null>("svc_enrollment_lookup", { p_token: token })
        : null;
      if (!enrollment) {
        await recordAttempt("enroll", ip, false);
        throw new HttpError(404, "El código de vinculación no es válido o ya venció. Pide uno nuevo.");
      }
      const options = await generateRegistrationOptions({
        rpName: RP_NAME, rpID,
        userID: new TextEncoder().encode(enrollment.member_id),
        userName: `${enrollment.display_name} · ${RP_NAME}`,
        userDisplayName: enrollment.display_name,
        attestationType: "none",
        excludeCredentials: enrollment.credential_ids.map((id) => ({ id })),
        authenticatorSelection: { residentKey: "required", userVerification: "required" },
        timeout: 120_000,
      });
      const challengeId = await rpc<string>("svc_challenge_put", { p_purpose: "enroll", p_challenge: options.challenge, p_enrollment_id: enrollment.enrollment_id });
      return { options, challengeId, display_name: enrollment.display_name, role: enrollment.role };
    }

    case "enroll-verify": {
      await guardRate("enroll", ip);
      const { challenge, enrollment_id } = await takeChallenge(body.challengeId, "enroll");
      let info;
      try {
        const result = await verifyRegistrationResponse({
          // deno-lint-ignore no-explicit-any
          response: body.response as any, expectedChallenge: challenge, expectedOrigin: origin, expectedRPID: rpID,
          requireUserVerification: true,
        });
        if (result.verified) info = result.registrationInfo;
      } catch (err) {
        console.warn("enroll-verify", err);
      }
      await recordAttempt("enroll", ip, !!info);
      if (!info) throw new HttpError(400, "No se pudo registrar la llave de acceso.");
      const label = typeof body.label === "string" ? body.label.slice(0, 60) : "";
      const memberId = await rpc<string>("svc_enrollment_complete", {
        p_enrollment_id: enrollment_id, p_credential_id: info.credential.id,
        p_public_key: isoBase64URL.fromBuffer(info.credential.publicKey), p_counter: info.credential.counter,
        p_transports: info.credential.transports ?? [], p_label: label,
      });
      return await issueSession(memberId, "passkey", info.credential.id);
    }

    case "pin": {
      const role = body.role;
      const pin = String(body.pin ?? "");
      if ((role !== "employee" && role !== "admin") || !/^\d{4}$/.test(pin)) throw new HttpError(400, "Solicitud inválida");
      const r = await rpc<{ status: string; member_id?: string }>("staff_pin_login_check", { p_role: role, p_pin: pin, p_ip: ip });
      if (r.status === "disabled") throw new HttpError(403, "El acceso con PIN está desactivado. Entra con tu llave de acceso.");
      if (r.status === "locked") throw new HttpError(429, "Demasiados intentos. Espera 15 minutos.");
      if (r.status !== "ok" || !r.member_id) throw new HttpError(401, "PIN incorrecto");
      return await issueSession(r.member_id, "pin", null);
    }

    case "recovery": {
      const code = String(body.code ?? "");
      if (code.length > 32) throw new HttpError(400, "Solicitud inválida");
      const r = await rpc<{ status: string; member_id?: string }>("staff_recovery_check", { p_code: code, p_ip: ip });
      if (r.status === "locked") throw new HttpError(429, "Demasiados intentos. Espera 15 minutos.");
      if (r.status !== "ok" || !r.member_id) throw new HttpError(401, "Código incorrecto o ya usado");
      return await issueSession(r.member_id, "recovery", null);
    }

    default:
      throw new HttpError(400, "Acción desconocida");
  }
}

Deno.serve(async (req) => {
  const origin = req.headers.get("origin");
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders(origin) });
  if (req.method !== "POST") return json({ error: "Método no permitido" }, 405, origin);
  // El origen es obligatorio: WebAuthn lo verifica y de él sale el rpID.
  if (!origin || !ALLOWED_ORIGINS.has(origin)) return json({ error: "Origen no permitido" }, 403, origin);

  const rpID = new URL(origin).hostname;
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0]?.trim() || "unknown";

  try {
    const body = (await req.json().catch(() => null)) as Body | null;
    if (!body || typeof body.action !== "string") throw new HttpError(400, "Solicitud inválida");
    return json(await handle(body.action, body, origin, rpID, ip), 200, origin);
  } catch (err) {
    if (err instanceof HttpError) return json({ error: err.message }, err.status, origin);
    console.error("staff-auth error", err);
    return json({ error: "No se pudo completar. Intenta de nuevo." }, 500, origin);
  }
});
