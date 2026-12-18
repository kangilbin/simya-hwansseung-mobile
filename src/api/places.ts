import { API_BASE } from './client';
import type { PlaceHit } from './types';

export async function searchPlaces(q: string, signal?: AbortSignal): Promise<PlaceHit[]> {
  const res = await fetch(`${API_BASE}/v1/places/search?q=${encodeURIComponent(q.trim())}`, { signal });
  if (!res.ok) throw new Error(`장소 검색 오류 (${res.status})`);
  return res.json();
}
