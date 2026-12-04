import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { supabase } from '../lib/supabase';
import type { StaffRole } from '../lib/domain';
import type { StaffTokens } from '../lib/staffAuth';

const memberSchema = z.object({
  member_id: z.string(),
  display_name: z.string(),
  role: z.enum(['employee', 'admin', 'owner']),
  method: z.enum(['passkey', 'pin', 'recovery']),
});
export type CurrentMember = z.infer<typeof memberSchema>;

interface AuthState {
  ready: boolean;
  member: CurrentMember | null;
  role: StaffRole | null;
  /** Guarda la sesión que entregó staff-auth. */
  acceptSession: (tokens: StaffTokens) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const [session, setSession] = useState<Session | null>(null);
  const [sessionReady, setSessionReady] = useState(false);

  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setSessionReady(true);
    });
    const { data } = supabase.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  // El rol vive en la BD (staff_whoami), no en el JWT: si el Propietario revoca el
  // dispositivo o desactiva a la persona, esta consulta regresa null y se cierra la sesión.
  const userId = session?.user.id ?? null;
  const whoami = useQuery({
    queryKey: ['whoami', userId],
    enabled: !!userId,
    refetchInterval: 60_000,
    queryFn: async (): Promise<CurrentMember | null> => {
      const { data, error } = await supabase.rpc('staff_whoami');
      if (error) throw error;
      return data ? memberSchema.parse(data) : null;
    },
  });

  const revoked = !!userId && whoami.isSuccess && whoami.data === null;
  useEffect(() => {
    if (revoked) void supabase.auth.signOut({ scope: 'local' }).then(() => qc.clear());
  }, [revoked, qc]);

  const acceptSession = useCallback(async (tokens: StaffTokens) => {
    const { error } = await supabase.auth.setSession({ access_token: tokens.access_token, refresh_token: tokens.refresh_token });
    if (error) throw error;
    qc.clear();
  }, [qc]);

  const logout = useCallback(async () => {
    await supabase.rpc('staff_end_session').then(() => undefined, () => undefined);
    await supabase.auth.signOut({ scope: 'local' });
    qc.clear();
  }, [qc]);

  const member = userId && !revoked ? whoami.data ?? null : null;
  const ready = sessionReady && (!userId || !whoami.isPending);
  const value = useMemo(
    () => ({ ready, member, role: member?.role ?? null, acceptSession, logout }),
    [ready, member, acceptSession, logout],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth debe usarse dentro de <AuthProvider>');
  return ctx;
}
