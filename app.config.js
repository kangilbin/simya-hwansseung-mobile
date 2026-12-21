// app.json 을 기본으로 쓰고, 비밀에 가까운 값(지도 Client ID)만 .env 에서 주입한다.
const base = require('./app.json').expo;

const naverClientId = process.env.EXPO_PUBLIC_NAVER_MAP_CLIENT_ID;
if (!naverClientId) {
  console.warn('[app.config] EXPO_PUBLIC_NAVER_MAP_CLIENT_ID 가 없습니다. .env 에 넣어야 지도가 뜹니다.');
}

module.exports = {
  expo: {
    ...base,
    plugins: [
      ...base.plugins,
      ['expo-build-properties', { android: { extraMavenRepos: ['https://repository.map.naver.com/archive/maven'] } }],
      ['@mj-studio/react-native-naver-map', { client_id: naverClientId ?? '' }],
    ],
  },
};
