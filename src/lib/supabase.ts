import { createClient } from '@supabase/supabase-js';
import type { Database } from './database.types';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

if (!url || !key) {
  throw new Error('Faltan VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY. Copia .env.example a .env.local.');
}

export const supabase = createClient<Database>(url, key, {
  auth: { persistSession: true, autoRefreshToken: true, storageKey: 'burbuclean-auth' },
});

/** Mensaje legible a partir de un error de Supabase/PostgREST. */
const NETWORK_ERROR = /failed to fetch|load failed|networkerror|network request failed/i;

export function errorMessage(err: unknown, fallback = 'Ocurrió un error. Intenta de nuevo.'): string {
  if (err && typeof err === 'object' && 'message' in err && typeof err.message === 'string' && NETWORK_ERROR.test(err.message)) {
    return 'No hay conexión. Revisa tu conexión a internet e intenta de nuevo.';
  }
  if (err && typeof err === 'object' && 'message' in err && typeof err.message === 'string' && err.message) {
    return err.message;
  }
  return fallback;
}
