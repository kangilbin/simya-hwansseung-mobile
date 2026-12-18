# 심야환승 mobile

Expo(React Native) 앱. 백엔드: 별도 저장소 `simya-hwansseung-backend` (`backend/`).

## 실행
```bash
npm install
EXPO_PUBLIC_API_URL=http://<PC-IP>:8000 npx expo start   # Android 에뮬레이터: http://10.0.2.2:8000
npx tsc --noEmit
```

## 구조
`src/{design,components,api,screens}` · 눌림 피드백은 `Gesture.Tap` + Reanimated(UI 스레드).

## 저장 정보
- 집·회사·최근 검색은 **이 폰 안(AsyncStorage)에만** 저장하고 서버로 보내지 않습니다. "저장한 정보 지우기"로 삭제.
- 서버로 가는 건 사용자가 직접 입력한 **익명 요금 제보**(좌표는 서버에서 ≈100m로 뭉갬)뿐입니다.
