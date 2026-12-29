import { color, route } from './tokens';

/** 수도권 지하철 노선별 공식 색. 노선 이름(예: "2호선 성수행", "신분당선 광교행")이 이 이름으로 시작하면 해당 색을 쓴다. */
const LINES: [prefix: string, hex: string][] = [
  ['1호선', '#0052A4'],
  ['2호선', '#00A84D'],
  ['3호선', '#EF7C1C'],
  ['4호선', '#00A5DE'],
  ['5호선', '#996CAC'],
  ['6호선', '#CD7C2F'],
  ['7호선', '#747F00'],
  ['8호선', '#E6186C'],
  ['9호선', '#BDB092'],
  ['경의선', '#77C4A3'],
  ['경의중앙선', '#77C4A3'],
  ['경강선', '#0054A6'],
  ['경춘선', '#0C8E72'],
  ['공항철도', '#0090D2'],
  ['서해선', '#81A914'],
  ['수인분당선', '#F5A200'],
  ['신림선', '#6789CA'],
  ['신분당선', '#D4003B'],
  ['의정부경전철', '#FDA600'],
  ['인천1호선', '#7CA8D5'],
  ['인천2호선', '#ED8B00'],
  ['우이신설선', '#B0CE18'],
  ['김포골드라인', '#A17800'],
  ['에버라인', '#56AB2D'],
];

/** 지하철이면 호선 색, 그 밖의 노선이거나 모르는 호선이면 기본 대중교통 색(파랑). */
export function transitColor(mode: 'bus' | 'subway' | undefined, routeName: string): string {
  if (mode !== 'subway') return route.bus;
  return LINES.find(([prefix]) => routeName.startsWith(prefix))?.[1] ?? route.bus;
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** 이 색 배경 위에 올릴 글자색. 지하철 앱처럼 대부분 흰 글씨를 쓰되, 흰 글씨 대비가 2.5:1 미만인 아주 밝은 색(노랑·연한 초록·베이지)만 어두운 글씨를 쓴다. 배지는 굵은 글씨라 일반 본문 기준(4.5:1)보다 낮게 잡았다. */
export function onColor(bg: string): string {
  const contrastWithWhite = 1.05 / (luminance(bg) + 0.05);
  return contrastWithWhite >= 2.5 ? color.inkInverse : color.ink;
}
