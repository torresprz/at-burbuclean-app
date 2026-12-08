import { supabase } from './supabase';

const recent = new Map<string, number>();

/**
 * Manda un error de la app a la BD para que el administrador lo vea en Resumen.
 * Nunca lanza: si no hay sesión o no hay red, se pierde en silencio. El mismo mensaje
 * se manda como mucho una vez por minuto.
 */
export function reportError(error: unknown): void {
  const err = error instanceof Error ? error : new Error(typeof error === 'string' ? error : JSON.stringify(error));
  const message = err.message || String(err);
  const now = Date.now();
  if (now - (recent.get(message) ?? 0) < 60_000) return;
  recent.set(message, now);
  void supabase.rpc('log_client_error', {
    p_message: message,
    p_stack: err.stack ?? '',
    p_url: location.hash || location.pathname,
    p_version: __APP_VERSION__,
    p_user_agent: navigator.userAgent,
  }).then(() => undefined, () => undefined);
}

/** Captura lo que truena fuera de React (código asíncrono, promesas sin catch). */
export function watchGlobalErrors(): void {
  window.addEventListener('error', (e) => reportError(e.error ?? e.message));
  window.addEventListener('unhandledrejection', (e) => reportError(e.reason));
}
