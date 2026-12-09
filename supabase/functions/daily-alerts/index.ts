// daily-alerts: resumen push de la mañana para todo el personal.
//
// La llama pg_cron cada mañana (migración 20261209110000_alerts_cron.sql). Es pública
// (verify_jwt = false) a propósito: la BD solo entrega el resumen una vez por día
// (claim_daily_alerts), así que llamarla de más no manda nada.
//
// Secretos (npx supabase secrets set): VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY.
import "@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "@supabase/supabase-js";
import webpush from "web-push";

interface Alerts {
  late: { folio: number; customer_name: string }[];
  pickup: { folio: number; customer_name: string; days: number }[];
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

const db = createClient(Deno.env.get("SUPABASE_URL")!, firstKey("SUPABASE_SECRET_KEYS", "SUPABASE_SERVICE_ROLE_KEY"), {
  auth: { persistSession: false, autoRefreshToken: false },
});

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Texto de la notificación; null si no hay nada que avisar. */
export function buildMessage({ late, pickup }: Alerts): { title: string; body: string } | null {
  if (late.length === 0 && pickup.length === 0) return null;
  const lines: string[] = [];
  if (late.length > 0) {
    const who = late.slice(0, 2).map((o) => o.customer_name).join(', ');
    lines.push(`${plural(late.length, 'orden atrasada', 'órdenes atrasadas')}: ${who}${late.length > 2 ? '…' : ''}`);
  }
  for (const o of pickup.slice(0, 3)) lines.push(`${o.customer_name} lleva ${o.days} días sin recoger (#${o.folio})`);
  if (pickup.length > 3) lines.push(`y ${plural(pickup.length - 3, 'cliente más', 'clientes más')} sin recoger`);
  const title = late.length > 0 ? 'Hay órdenes atrasadas' : 'Ropa sin recoger';
  return { title, body: lines.join('\n') };
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });

  const publicKey = Deno.env.get("VAPID_PUBLIC_KEY");
  const privateKey = Deno.env.get("VAPID_PRIVATE_KEY");
  if (!publicKey || !privateKey) return Response.json({ error: "Faltan las llaves VAPID" }, { status: 500 });
  webpush.setVapidDetails("https://torresprz.github.io/at-burbuclean-app/", publicKey, privateKey);

  // Primero los celulares: si esto falla, el día no se marca como enviado.
  const { data: subs, error: subsError } = await db.from("push_subscriptions").select("endpoint, p256dh, auth");
  if (subsError) return Response.json({ error: subsError.message }, { status: 500 });

  const { data, error } = await db.rpc("claim_daily_alerts");
  if (error) return Response.json({ error: error.message }, { status: 500 });
  if (!data) return Response.json({ status: "ya se mandó hoy" });

  const message = buildMessage(data as Alerts);
  if (!message) return Response.json({ status: "nada que avisar" });

  const payload = JSON.stringify({ ...message, url: "#/app/avisos", tag: "burbuclean-resumen" });
  let sent = 0;
  const gone: string[] = [];
  await Promise.all((subs ?? []).map(async (s) => {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 12 * 3600 });
      sent++;
    } catch (e) {
      const status = (e as { statusCode?: number }).statusCode;
      // 404/410: el celular quitó el permiso o desinstaló la app.
      if (status === 404 || status === 410) gone.push(s.endpoint);
      else console.error("push falló", status, (e as Error).message);
    }
  }));
  if (gone.length) await db.from("push_subscriptions").delete().in("endpoint", gone);

  return Response.json({ status: "enviado", sent, removed: gone.length, total: subs?.length ?? 0 });
});
