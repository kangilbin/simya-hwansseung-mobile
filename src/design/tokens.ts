/** 심야환승 디자인 토큰. 모노크롬 + 포인트 1색(절약 금액에만). */
export const color = {
  paper: '#F6F5F1', // app.json 스플래시 배경과 같은 값이라 함께 바꿔야 한다
  ink: '#111318',
  sub: '#5E626B',
  mute: '#9A9DA4',
  line: '#E3E1DA',
  saving: '#1B7F5C',
  live: '#D1242F', // 도착 카운트다운(남은 시간)
  inkInverse: '#F6F5F1',
} as const;

/** 경로 구간 색. 지도 선과 안내 배지에 함께 쓰며, 선 모양(실선·점선)으로도 구분한다. */
export const route = {
  bus: '#1F5FD6',
  taxi: '#C2410C',
  walk: '#3F434B',
} as const;

export const font = {
  regular: 'NotoSansKR_400Regular',
  medium: 'NotoSansKR_500Medium',
  bold: 'NotoSansKR_700Bold',
  /** 앱 이름 같은 로고 글자에만 쓴다 */
  brand: 'BlackHanSans_400Regular',
} as const;

export const space = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32, xxl: 48 } as const;

export const type = {
  hero: { fontFamily: font.bold, fontSize: 40, lineHeight: 48, letterSpacing: -1.2 },
  title: { fontFamily: font.bold, fontSize: 26, lineHeight: 34, letterSpacing: -0.6 },
  price: { fontFamily: font.bold, fontSize: 22, lineHeight: 28, letterSpacing: -0.4 },
  body: { fontFamily: font.medium, fontSize: 16, lineHeight: 24 },
  small: { fontFamily: font.regular, fontSize: 13, lineHeight: 18 },
  label: { fontFamily: font.medium, fontSize: 12, lineHeight: 16, letterSpacing: 0.4 },
} as const;

export const hairline = 1;
