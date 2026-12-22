const won = new Intl.NumberFormat('ko-KR');

export const formatWon = (n: number) => `${won.format(n)}원`;

export function formatMinutes(m: number) {
  const h = Math.floor(m / 60);
  const r = m % 60;
  return h > 0 ? `${h}시간 ${r}분` : `${r}분`;
}

/** 걷는 시간 안내. 서버가 걷기를 분당 70m로 계산하므로 같은 값으로 맞춘다. */
export const walkTime = (meters: number) => `약 ${formatMinutes(Math.max(1, Math.round(meters / 70)))}`;
