import { Alert, Linking } from 'react-native';
import * as Location from 'expo-location';

export type Fix = { latitude: number; longitude: number };
export type FixResult = { ok: true; fix: Fix } | { ok: false; reason: 'denied' | 'unavailable' };

const FRESH_MS = 60_000;     // 이만큼 이내에 얻은 위치는 다시 재지 않고 바로 쓴다
const MEASURE_MS = 8_000;   // 새로 재는 데 이보다 오래 걸리면 포기하고 알린다
let recent: { fix: Fix; at: number } | null = null;

const remember = (fix: Fix) => {
  recent = { fix, at: Date.now() };
  return fix;
};
const toFix = (p: Location.LocationObject): Fix => ({ latitude: p.coords.latitude, longitude: p.coords.longitude });

/** 권한이 있다고 보고 위치를 얻는다. 최근 위치 → 기기에 저장된 마지막 위치 → 새로 측정(시간 제한) 순으로 시도한다. */
async function resolveFix(): Promise<Fix | null> {
  if (recent && Date.now() - recent.at < FRESH_MS) return recent.fix;
  const last = await Location.getLastKnownPositionAsync({ maxAge: FRESH_MS * 5 });
  if (last) return remember(toFix(last));
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const measured = await Promise.race([
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
      new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), MEASURE_MS);
      }),
    ]);
    return measured ? remember(toFix(measured)) : null;
  } finally {
    clearTimeout(timer);   // 측정이 먼저 끝나면 남은 타이머를 치운다
  }
}

/** 버튼을 눌렀을 때 권한을 묻고(처음 한 번), 현재 위치를 얻는다. */
export async function getCurrentFix(): Promise<FixResult> {
  try {
    const perm = await Location.requestForegroundPermissionsAsync();
    if (!perm.granted) return { ok: false, reason: 'denied' };
    const fix = await resolveFix();
    return fix ? { ok: true, fix } : { ok: false, reason: 'unavailable' };
  } catch {
    return { ok: false, reason: 'unavailable' };
  }
}

/** 실패 이유를 한 번 알려준다. 권한 거부면 설정으로 바로 갈 수 있게 한다. */
export function explainFailure(reason: 'denied' | 'unavailable') {
  if (reason === 'denied') {
    Alert.alert('위치 권한이 필요해요', '설정에서 위치 권한을 허용해 주세요.', [
      { text: '취소', style: 'cancel' },
      { text: '설정 열기', onPress: () => Linking.openSettings() },
    ]);
  } else {
    Alert.alert('현재 위치를 확인하지 못했어요', '잠시 뒤에 다시 눌러 주세요. 위치 서비스가 켜져 있는지도 확인해 주세요.');
  }
}

/** 이동 중에도 위치를 따라가도록 구독한다(권한이 이미 있을 때만 부른다). 반환값을 부르면 구독이 끝난다. */
export async function watchFix(onFix: (f: Fix) => void): Promise<() => void> {
  const sub = await Location.watchPositionAsync(
    { accuracy: Location.Accuracy.Balanced, distanceInterval: 10, timeInterval: 3000 },
    (p) => onFix(remember(toFix(p))),
  );
  return () => sub.remove();
}

/** 권한이 이미 허용돼 있을 때만 현재 위치를 얻는다. 권한 창은 띄우지 않는다. */
export async function getFixIfAllowed(): Promise<Fix | null> {
  try {
    const perm = await Location.getForegroundPermissionsAsync();
    return perm.granted ? await resolveFix() : null;
  } catch {
    return null;
  }
}
