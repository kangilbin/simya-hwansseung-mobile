import type { Place, SearchResponse } from './types';

// 실기기: 같은 Wi-Fi의 PC IP, 안드로이드 에뮬레이터: http://10.0.2.2:8000
export const API_BASE = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:8000';

export async function searchRoutes(origin: Place, destination: Place): Promise<SearchResponse> {
  const res = await fetch(`${API_BASE}/v1/routes/search`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ origin, destination }),
  });
  if (!res.ok) throw new Error(`서버 오류 (${res.status})`);
  return res.json();
}

export async function reportFare(body: {
  origin_lat: number;
  origin_lng: number;
  dest_lat: number;
  dest_lng: number;
  estimated_fare: number;
  actual_fare: number;
}): Promise<void> {
  const res = await fetch(`${API_BASE}/v1/fare-reports`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...body, taken_at: new Date().toISOString() }),
  });
  if (res.status === 429) throw new Error('잠시 후 다시 시도해 주세요');
  if (!res.ok) throw new Error('보내지 못했어요');
}
