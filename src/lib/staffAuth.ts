// Cliente de la Edge Function staff-auth: passkeys (WebAuthn), PIN temporal y recuperación.
import {
  WebAuthnError,
  browserSupportsWebAuthn,
  startAuthentication,
  startRegistration,
  type PublicKeyCredentialCreationOptionsJSON,
  type PublicKeyCredentialRequestOptionsJSON,
} from '@simplewebauthn/browser';
import { FunctionsHttpError } from '@supabase/supabase-js';
import { z } from 'zod';
import { supabase } from './supabase';

export const tokensSchema = z.object({
  access_token: z.string(),
  refresh_token: z.string(),
  display_name: z.string(),
  role: z.enum(['employee', 'admin', 'owner']),
});
export type StaffTokens = z.infer<typeof tokensSchema>;

export interface LoginChallenge { options: PublicKeyCredentialRequestOptionsJSON; challengeId: string }
export interface EnrollChallenge {
  options: PublicKeyCredentialCreationOptionsJSON;
  challengeId: string;
  display_name: string;
  role: 'employee' | 'admin' | 'owner';
}

async function call<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke('staff-auth', { body });
  if (error) {
    let message = 'No se pudo conectar. Revisa tu internet e intenta de nuevo.';
    if (error instanceof FunctionsHttpError) {
      const payload = (await error.context.json().catch(() => null)) as { error?: string } | null;
      if (payload?.error) message = payload.error;
    }
    throw new Error(message);
  }
  return data as T;
}

export const supportsPasskeys = () => browserSupportsWebAuthn();

// Los retos se piden ANTES del toque: Safari (iOS) exige que la llamada a WebAuthn ocurra
// directamente dentro del gesto del usuario, sin esperas de red de por medio.
export const prepareLogin = () => call<LoginChallenge>({ action: 'login-options' });
export const prepareEnroll = (token: string) => call<EnrollChallenge>({ action: 'enroll-options', token });

export async function loginWithPasskey(challenge: LoginChallenge): Promise<StaffTokens> {
  const response = await startAuthentication({ optionsJSON: challenge.options });
  return tokensSchema.parse(await call({ action: 'login-verify', challengeId: challenge.challengeId, response }));
}

export async function enrollPasskey(challenge: EnrollChallenge, label: string): Promise<StaffTokens> {
  const response = await startRegistration({ optionsJSON: challenge.options });
  return tokensSchema.parse(await call({ action: 'enroll-verify', challengeId: challenge.challengeId, response, label }));
}

export async function loginWithPin(role: 'employee' | 'admin', pin: string): Promise<StaffTokens> {
  return tokensSchema.parse(await call({ action: 'pin', role, pin }));
}

export async function loginWithRecovery(code: string): Promise<StaffTokens> {
  return tokensSchema.parse(await call({ action: 'recovery', code }));
}

/** Mensaje claro para los errores del navegador al usar la passkey. */
export function passkeyErrorMessage(err: unknown): string {
  if (err instanceof WebAuthnError) {
    if (err.code === 'ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED') return 'Este dispositivo ya está vinculado. Ya puedes entrar.';
    if (err.code === 'ERROR_CEREMONY_ABORTED') return 'Se canceló. Intenta de nuevo.';
  }
  if (err instanceof Error) {
    if (err.name === 'NotAllowedError') return 'Se canceló o tardó demasiado. Intenta de nuevo.';
    if (err.name === 'SecurityError') return 'Este sitio no puede usar passkeys desde aquí.';
    return err.message;
  }
  return 'Ocurrió un error. Intenta de nuevo.';
}

/** Nombre legible del dispositivo para la lista de "Dispositivos vinculados". */
export function deviceLabel(): string {
  const ua = navigator.userAgent;
  const kind = /iPhone/.test(ua) ? 'iPhone'
    : /iPad|Macintosh.*Mobile/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) ? 'iPad'
    : /Android/.test(ua) ? 'Android'
    : /Macintosh/.test(ua) ? 'Mac'
    : /Windows/.test(ua) ? 'Windows'
    : 'Dispositivo';
  const date = new Date().toLocaleDateString('es-MX', { day: 'numeric', month: 'short', year: 'numeric' });
  return `${kind} · ${date}`;
}
