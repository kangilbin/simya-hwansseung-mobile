import type { Place, SearchResponse, SortMode } from './types';

// 실기기: 같은 Wi-Fi의 PC IP, 안드로이드 에뮬레이터: http://10.0.2.2:8000
export const API_BASE = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:8000';

export async function searchRoutes(origin: Place, destination: Place, sort: SortMode = 'recommended'): Promise<SearchResponse> {
  const res = await fetch(`${API_BASE}/v1/routes/search`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ origin, destination, sort }),
  });
  if (!res.ok) throw new Error(`서버 오류 (${res.status})`);
  return res.json();
}
