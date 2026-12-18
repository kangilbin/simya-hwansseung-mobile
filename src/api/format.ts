const won = new Intl.NumberFormat('ko-KR');

export const formatWon = (n: number) => `${won.format(n)}원`;

export function formatMinutes(m: number) {
  const h = Math.floor(m / 60);
  const r = m % 60;
  return h > 0 ? `${h}시간 ${r}분` : `${r}분`;
}
