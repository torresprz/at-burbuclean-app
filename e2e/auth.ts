import { createClient } from '@supabase/supabase-js';
import type { Page } from '@playwright/test';

const URL = process.env.VITE_SUPABASE_URL ?? '';
const KEY = process.env.VITE_SUPABASE_ANON_KEY ?? '';
const ORIGIN = 'http://127.0.0.1:5173';
const PINS = { employee: '1234', admin: '2026' } as const; // PIN por defecto de la migración inicial

/**
 * Entra con el PIN por la Edge Function real y deja la sesión en el almacenamiento de la app
 * (la pantalla de entrada solo usa passkeys, que no hay en el navegador de pruebas).
 * Llamar antes del primer page.goto.
 */
export async function loginAs(page: Page, role: keyof typeof PINS): Promise<void> {
  const res = await fetch(`${URL}/functions/v1/staff-auth`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: ORIGIN, apikey: KEY },
    body: JSON.stringify({ action: 'pin', role, pin: PINS[role] }),
  });
  if (!res.ok) throw new Error(`staff-auth ${res.status}: ${await res.text()}`);
  const tokens = await res.json() as { access_token: string; refresh_token: string };

  // supabase-js arma la sesión con el mismo formato que guarda la app.
  const store = new Map<string, string>();
  const client = createClient(URL, KEY, {
    auth: {
      storageKey: 'burbuclean-auth', persistSession: true, autoRefreshToken: false,
      storage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => { store.set(k, v); }, removeItem: (k) => { store.delete(k); } },
    },
  });
  const { error } = await client.auth.setSession(tokens);
  if (error) throw error;
  const saved = store.get('burbuclean-auth');
  if (!saved) throw new Error('No se guardó la sesión');

  // Se guarda antes de que cargue la app, en cada navegación (el último loginAs gana).
  await page.addInitScript((v) => localStorage.setItem('burbuclean-auth', v), saved);
}
