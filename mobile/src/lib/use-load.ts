import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api, message } from './api';

/** Loads a path, and again whenever the screen regains focus or the path changes. */
export function useLoad<T>(path: string) {
  const [state, setState] = useState<{ path: string; data?: T; error?: string }>({ path });
  const [refreshing, setRefreshing] = useState(false);
  const latest = useRef(0);
  const started = useRef({ path: '', at: 0 });

  const load = useCallback(async () => {
    const call = ++latest.current;
    started.current = { path, at: Date.now() };
    try {
      const data = await api<T>('GET', path);
      if (call === latest.current) setState({ path, data });
    } catch (e) {
      if (call === latest.current) setState((s) => ({ path, data: s.path === path ? s.data : undefined, error: message(e) }));
    }
  }, [path]);
  // Load on mount too: a screen swapped in by signing in can miss its first focus event on Android.
  const loadOnce = useCallback(() => {
    if (started.current.path !== path || Date.now() - started.current.at > 1000) void load();
  }, [load, path]);
  useEffect(loadOnce, [loadOnce]);
  useFocusEffect(loadOnce);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);
  // Never show one month's data under another month's title.
  const current = state.path === path ? state : { path };
  return { data: (current as typeof state).data, error: (current as typeof state).error, reload: load, refresh, refreshing };
}
