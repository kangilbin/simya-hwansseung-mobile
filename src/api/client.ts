import type { Place, SearchResponse } from './types';

// 실기기: 같은 Wi-Fi의 PC IP, 안드로이드 에뮬레이터: http://10.0.2.2:8000
export const API_BASE = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:8000';

export async function searchRoutes(origin: Place, destination: Place): Promise<SearchResponse> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE}/v1/routes/search`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ origin, destination }),
    });
  } catch (e) {
    throw new Error('네트워크 연결을 확인해 주세요', { cause: e });
  }
  if (!res.ok) throw new Error(`서버 오류 (${res.status})`);
  return res.json();
}
