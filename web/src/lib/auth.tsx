import { createContext, useContext, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import type { User } from '@supabase/supabase-js';
import { supabase } from './supabase';

export type Profile = {
  id: string;
  username: string;
  full_name: string;
  role: 'PIC' | 'ADMIN' | 'MANAGER' | 'SPV';
  warehouse_id: string | null;
  is_active: boolean;
};

type Ctx = {
  user: User | null;
  profile: Profile | null;
  loading: boolean;
  token: string | null;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthCtx = createContext<Ctx | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  async function loadProfile(u: User) {
    const { data } = await supabase.from('profiles').select('*').eq('id', u.id).single();
    setProfile((data as Profile) ?? null);
  }

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      const s = data.session;
      setUser(s?.user ?? null);
      setToken(s?.access_token ?? null);
      if (s?.user) loadProfile(s.user).finally(() => setLoading(false));
      else setLoading(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_evt, s) => {
      setUser(s?.user ?? null);
      setToken(s?.access_token ?? null);
      if (s?.user) loadProfile(s.user);
      else setProfile(null);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  const signIn = async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
  };
  const signOut = async () => {
    // Clear in-memory query cache supaya user lain tidak lihat data sesi lama
    const { clearCache } = await import('./qcache');
    clearCache();
    await supabase.auth.signOut();
  };

  return <AuthCtx.Provider value={{ user, profile, loading, token, signIn, signOut }}>{children}</AuthCtx.Provider>;
}

export function useAuth() {
  const v = useContext(AuthCtx);
  if (!v) throw new Error('useAuth di luar AuthProvider');
  return v;
}
