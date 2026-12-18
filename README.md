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
