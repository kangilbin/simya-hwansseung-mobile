/** 앱의 모든 네이버 지도가 같이 쓰는 기본 설정: 조작 버튼을 모두 끄고 회전·기울임을 막는다. */
export const BASE_MAP_PROPS = {
  isShowCompass: false,
  isShowScaleBar: false,
  isShowZoomControls: false,
  isShowLocationButton: false,
  isRotateGesturesEnabled: false,
  isTiltGesturesEnabled: false,
  logoAlign: 'TopLeft',
  locale: 'ko',
} as const;
