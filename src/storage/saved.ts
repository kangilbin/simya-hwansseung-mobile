import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';
import type { Place } from '../api/types';

// 개인 데이터는 기기 안에만 저장한다(서버로 보내지 않음).
const KEY = 'simya.saved.v1';
const MAX_RECENTS = 20;

export type Recent = { origin: Place; dest: Place };
export type Saved = { home: Place | null; work: Place | null; recents: Recent[] };

const EMPTY: Saved = { home: null, work: null, recents: [] };

async function read(): Promise<Saved> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    return raw ? { ...EMPTY, ...JSON.parse(raw) } : EMPTY;
  } catch {
    return EMPTY; // 저장소 손상 시 빈 상태로 시작
  }
}

const sameRecent = (a: Recent, b: Recent) => a.origin.name === b.origin.name && a.dest.name === b.dest.name;

export function useSaved() {
  const [saved, setSaved] = useState<Saved>(EMPTY);

  useEffect(() => {
    read().then(setSaved);
  }, []);

  const update = useCallback((fn: (s: Saved) => Saved) => {
    setSaved((prev) => {
      const next = fn(prev);
      AsyncStorage.setItem(KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  }, []);

  const setHome = useCallback((p: Place) => update((s) => ({ ...s, home: p })), [update]);
  const setWork = useCallback((p: Place) => update((s) => ({ ...s, work: p })), [update]);
  const clearHome = useCallback(() => update((s) => ({ ...s, home: null })), [update]);
  const clearWork = useCallback(() => update((s) => ({ ...s, work: null })), [update]);
  const addRecent = useCallback(
    (r: Recent) =>
      update((s) => ({ ...s, recents: [r, ...s.recents.filter((x) => !sameRecent(x, r))].slice(0, MAX_RECENTS) })),
    [update],
  );
  const clearAll = useCallback(() => update(() => EMPTY), [update]);

  return { saved, setHome, setWork, clearHome, clearWork, addRecent, clearAll };
}
