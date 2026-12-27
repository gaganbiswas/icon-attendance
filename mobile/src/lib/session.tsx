import * as SecureStore from 'expo-secure-store';
import { createContext, use, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';
import { api, ApiError, message, setSignedOutHandler, setToken } from './api';
import { setReminders } from './reminders';
import type { Org, User } from './types';

const KEY = 'attendance.session';
const store = Platform.OS === 'web'
  ? {
      get: async () => localStorage.getItem(KEY),
      set: async (v: string) => localStorage.setItem(KEY, v),
      clear: async () => localStorage.removeItem(KEY),
    }
  : {
      get: () => SecureStore.getItemAsync(KEY),
      set: (v: string) => SecureStore.setItemAsync(KEY, v),
      clear: () => SecureStore.deleteItemAsync(KEY),
    };

export interface Me { user: User; org: Org }
interface Session {
  me: Me | null; loading: boolean; error: string | null;
  signIn(token: string): Promise<void>; signOut(): Promise<void>; refresh(): Promise<void>;
}
const Context = createContext<Session>(null!);
export const useSession = () => use(Context);
/** For screens that only exist while signed in. */
export const useMe = () => useSession().me!;

export function SessionProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const clear = useCallback(async () => {
    setToken(null);
    setMe(null);
    await Promise.all([store.clear(), setReminders([]).catch(() => {})]);
  }, []);

  const refresh = useCallback(async () => {
    setError(null);
    try {
      const saved = await store.get();
      if (!saved) return;
      setToken(saved);
      setMe(await api<Me>('GET', '/me'));
    } catch (e) {
      // Being offline must not sign anybody out; a 401 has already cleared the session.
      if (!(e instanceof ApiError && e.status === 401)) setError(message(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setSignedOutHandler(() => void clear());
    void refresh();
  }, [clear, refresh]);

  const value = useMemo<Session>(() => ({
    me, loading, error, refresh,
    async signIn(token) {
      setToken(token);
      const next = await api<Me>('GET', '/me');
      await store.set(token);
      setMe(next);
    },
    async signOut() {
      await api('POST', '/auth/logout').catch(() => {});
      await clear();
    },
  }), [me, loading, error, refresh, clear]);
  return <Context value={value}>{children}</Context>;
}
