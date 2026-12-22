import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { NaverMapMarkerOverlay, type NaverMapViewRef } from '@mj-studio/react-native-naver-map';
import { color } from '../design/tokens';
import { explainFailure, getCurrentFix, getFixIfAllowed, watchFix, type Fix } from '../location/locate';

/** 지도 위 내 위치 표시: 중심점 + 옅은 원 */
export const MyLocationMarker = memo(function MyLocationMarker({ fix }: { fix: Fix }) {
  return (
    <NaverMapMarkerOverlay latitude={fix.latitude} longitude={fix.longitude} width={44} height={44} anchor={{ x: 0.5, y: 0.5 }} isForceShowIcon isHideCollidedMarkers={false} zIndex={10}>
      <View style={styles.halo}>
        <View style={styles.dot} />
      </View>
    </NaverMapMarkerOverlay>
  );
});

/** '내 위치' 버튼의 동작: 처음 누르면 권한을 묻고 현재 위치로 지도를 옮긴 뒤, 이동하는 동안 표시를 계속 갱신한다. */
export function useMyLocation(mapRef: React.RefObject<NaverMapViewRef | null>) {
  const [fix, setFix] = useState<Fix | null>(null);
  const [loading, setLoading] = useState(false);
  const stop = useRef<(() => void) | null>(null);
  const latest = useRef<Fix | null>(null);
  const mounted = useRef(true);

  const follow = useCallback(async (first: Fix) => {
    latest.current = first;
    setFix(first);
    const unsubscribe = (await watchFix((f) => {
      latest.current = f;
      setFix(f);
    }).catch(() => null)) ?? null;
    if (mounted.current) stop.current = unsubscribe;
    else unsubscribe?.();   // 기다리는 사이 화면이 닫혔으면 구독이 남지 않게 바로 끊는다
  }, []);

  // 지도 탭이 열리면, 이미 권한을 허용한 경우 바로 내 위치를 표시한다(처음이라면 버튼을 눌러야 권한을 묻는다)
  useEffect(() => {
    let alive = true;
    mounted.current = true;
    getFixIfAllowed().then((f) => {
      if (alive && f && !latest.current) follow(f);
    });
    return () => {
      alive = false;
      mounted.current = false;
      stop.current?.();
    };
  }, [follow]);

  const press = useCallback(async () => {
    // 이미 따라가는 중이면 지금 위치로 지도만 다시 맞춘다
    if (latest.current) {
      mapRef.current?.animateCameraTo({ ...latest.current, zoom: 16, duration: 350 });
      return;
    }
    setLoading(true);
    const r = await getCurrentFix();
    setLoading(false);
    if (!r.ok) return explainFailure(r.reason);
    mapRef.current?.animateCameraTo({ ...r.fix, zoom: 16, duration: 350 });
    if (!latest.current) await follow(r.fix);
  }, [mapRef, follow]);

  return { fix, loading, press };
}

const styles = StyleSheet.create({
  halo: { width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(17,19,24,0.14)', alignItems: 'center', justifyContent: 'center' },
  dot: { width: 20, height: 20, borderRadius: 10, backgroundColor: color.ink, borderWidth: 3, borderColor: color.paper },
});
