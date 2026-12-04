import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { FunctionsHttpError } from '@supabase/supabase-js';
import { useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { supabase } from '../lib/supabase';
import type { StaffRole } from '../lib/domain';

interface AuthState {
  ready: boolean;
  role: StaffRole | null;
  loginWithPin: (role: StaffRole, pin: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

const tokensSchema = z.object({ access_token: z.string(), refresh_token: z.string() });

function roleFromSession(session: Session | null): StaffRole | null {
  const r = session?.user.app_metadata?.staff_role;
  return r === 'employee' || r === 'admin' ? r : null;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setReady(true);
    });
    const { data } = supabase.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  const loginWithPin = useCallback(async (role: StaffRole, pin: string) => {
    const { data, error } = await supabase.functions.invoke('pin-login', { body: { role, pin } });
    if (error) {
      let message = 'No se pudo iniciar sesión';
      if (error instanceof FunctionsHttpError) {
        const body = await error.context.json().catch(() => null) as { error?: string } | null;
        if (body?.error) message = body.error;
      }
      throw new Error(message);
    }
    const tokens = tokensSchema.parse(data);
    const { error: sessionError } = await supabase.auth.setSession(tokens);
    if (sessionError) throw sessionError;
    qc.clear();
  }, [qc]);

  const logout = useCallback(async () => {
    // scope local: cierra solo este dispositivo; otros mostradores siguen con su sesión.
    await supabase.auth.signOut({ scope: 'local' });
    qc.clear();
  }, [qc]);

  const value = useMemo(() => ({ ready, role: roleFromSession(session), loginWithPin, logout }), [ready, session, loginWithPin, logout]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth debe usarse dentro de <AuthProvider>');
  return ctx;
}
