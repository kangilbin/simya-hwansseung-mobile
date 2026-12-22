import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { BackHandler, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { NaverMapMarkerOverlay, NaverMapPolylineOverlay, NaverMapView } from '@mj-studio/react-native-naver-map';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { formatMinutes, formatWon } from '../api/format';
import { tagLabel } from '../api/tags';
import type { Place, RouteOption } from '../api/types';
import { color, font, hairline, space, type } from '../design/tokens';

type Props = {
  options: RouteOption[];
  /** 처음 강조할 옵션 번호. null 이면 지도를 닫는다. */
  initialIndex: number | null;
  origin: Place | null;
  dest: Place | null;
  onClose: () => void;
};

type LatLng = { latitude: number; longitude: number };
type Pin = { key: string; at: LatLng; label: string; kind: 'start' | 'board' | 'alight' | 'end' };

const DOT = 14;
const ll = (lat: number, lng: number): LatLng => ({ latitude: lat, longitude: lng });

/** 두 지점 사이 대략적인 거리(m). 라벨 겹침 판단용이라 근사로 충분하다. */
const approxMeters = (a: LatLng, b: LatLng) =>
  Math.hypot((a.latitude - b.latitude) * 111_000, (a.longitude - b.longitude) * 88_000);

/** 가까운 지점의 라벨이 서로 가리지 않도록 하나로 합친다(예: '출발 · 승차 9303'). */
function mergeNearby(pins: Pin[], meters = 350): Pin[] {
  const out: Pin[] = [];
  for (const p of pins) {
    const prev = out[out.length - 1];
    if (prev && approxMeters(prev.at, p.at) < meters) {
      const kind = p.kind === 'end' || prev.kind === 'end' ? 'end' : prev.kind;
      out[out.length - 1] = { key: `${prev.key}${p.key}`, at: p.at, label: `${prev.label} · ${p.label}`, kind };
    } else {
      out.push(p);
    }
  }
  return out;
}

/** 선 모양으로 수단을 구분한다(색만으로 구분하지 않음): 대중교통 = 실선, 택시 = 긴 점선, 도보 = 짧은 점선.
 *  두 경로를 함께 그리므로 선택된 경로는 굵고 진하게, 선택되지 않은 경로는 얇고 옅게 그린다. */
type Mode = 'transit' | 'taxi' | 'walk';
type LineStyle = { width: number; pattern?: number[]; capType: 'Round' | 'Butt' };
const LINE: Record<Mode, LineStyle> = {
  transit: { width: 6, capType: 'Round' },
  taxi: { width: 6, pattern: [14, 10], capType: 'Butt' },
  walk: { width: 3, pattern: [2, 8], capType: 'Round' },
};
const THIN = 3;   // 선택되지 않은 경로의 굵기

/** 경로 전체가 한 화면에 들어오는 영역. 아래 요약 패널이 가리는 만큼 남쪽을 더 넓힌다. */
function regionFor(points: LatLng[]) {
  const lats = points.map((p) => p.latitude);
  const lngs = points.map((p) => p.longitude);
  const minLat = Math.min(...lats), maxLat = Math.max(...lats);
  const minLng = Math.min(...lngs), maxLng = Math.max(...lngs);
  const dLat = Math.max(maxLat - minLat, 0.004);
  const dLng = Math.max(maxLng - minLng, 0.004);
  return {
    latitude: minLat - dLat * 0.45,
    longitude: minLng - dLng * 0.18,
    latitudeDelta: dLat * 1.65,
    longitudeDelta: dLng * 1.36,
  };
}

/** 마커 모양(색이 아니라 모양으로 구분): 출발 = 속 빈 원, 승차 = 원, 하차 = 사각형, 도착 = 큰 사각형 */
function Shape({ kind }: { kind: Pin['kind'] }) {
  return <View style={[styles.dot, kind === 'start' && styles.dotHollow, kind === 'alight' && styles.dotSquare, kind === 'end' && styles.dotEnd]} />;
}

type Geo = {
  pins: Pin[];
  lines: { key: string; coords: LatLng[]; mode: Mode }[];
};

/** 옵션 하나를 지도에 그릴 선·마커로 바꾼다. 택시 구간은 실제 도로 경로가 있으면 그것을 쓴다. */
function geoFor(option: RouteOption, origin: Place, dest: Place): Geo {
  const { bus, taxi } = option;
  const start = ll(origin.lat, origin.lng);
  const end = ll(dest.lat, dest.lng);
  const pins: Pin[] = [{ key: 's', at: start, label: '출발', kind: 'start' }];
  const lines: Geo['lines'] = [];
  const taxiCoords = (from: LatLng) => (taxi.path && taxi.path.length > 1 ? taxi.path.map(([la, lo]) => ll(la, lo)) : [from, end]);
  if (bus) {
    const board = ll(bus.board_lat, bus.board_lng);
    const alight = ll(bus.alight_lat, bus.alight_lng);
    lines.push({ key: 'w1', coords: [start, board], mode: 'walk' });
    lines.push({ key: 'bus', coords: bus.path.map(([la, lo]) => ll(la, lo)), mode: 'transit' });
    lines.push({ key: 'last', coords: taxi.walk ? [alight, end] : taxiCoords(alight), mode: taxi.walk ? 'walk' : 'taxi' });
    pins.push({ key: 'b', at: board, label: `승차 ${bus.route_name}`, kind: 'board' });
    pins.push({ key: 'a', at: alight, label: taxi.walk ? '하차' : '하차 · 택시', kind: 'alight' });
  } else {
    lines.push({ key: 'taxi', coords: taxiCoords(start), mode: 'taxi' });
  }
  pins.push({ key: 'e', at: end, label: '도착', kind: 'end' });
  return { pins: mergeNearby(pins), lines };
}

export const RouteMap = memo(function RouteMap({ options, initialIndex, origin, dest, onClose }: Props) {
  const insets = useSafeAreaInsets();
  const [picked, setPicked] = useState<number | null>(null);   // 사용자가 아래에서 고른 옵션(없으면 처음 연 옵션)
  const close = useCallback(() => {
    setPicked(null);
    onClose();
  }, [onClose]);

  // Android 뒤로가기로 지도를 닫는다(지도가 열려 있을 때만 가로챈다)
  const isOpen = initialIndex !== null;
  useEffect(() => {
    if (!isOpen) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      close();
      return true;
    });
    return () => sub.remove();
  }, [isOpen, close]);

  const geos = useMemo(() => (origin && dest ? options.map((o) => geoFor(o, origin, dest)) : []), [options, origin, dest]);
  // 처음 보이는 영역은 두 경로를 모두 담는다(선택을 바꿔도 지도가 움직이지 않는다)
  const region = useMemo(
    () => (geos.length ? regionFor(geos.flatMap((g) => g.lines.flatMap((l) => l.coords).concat(g.pins.map((p) => p.at)))) : null),
    [geos],
  );

  const open = initialIndex !== null && region !== null && geos.length > 0;
  const sel = Math.min(picked ?? initialIndex ?? 0, Math.max(geos.length - 1, 0));
  const current = geos[sel];

  return (
    // Modal 은 별도 창이라 안의 버튼이 터치를 못 받아, 같은 화면 위에 덮는 방식으로 그린다
    <>
      {open && current && region ? (
        <Animated.View entering={FadeIn.duration(180)} style={styles.root}>
          <NaverMapView
            style={StyleSheet.absoluteFill}
            initialRegion={region}
            isShowCompass={false}
            isShowScaleBar={false}
            isShowZoomControls={false}
            isShowLocationButton={false}
            isRotateGesturesEnabled={false}
            isTiltGesturesEnabled={false}
            logoAlign="TopLeft"
            locale="ko"
          >
            {/* 선택되지 않은 경로를 먼저(아래에), 선택된 경로를 나중에(위에) 그린다 */}
            {geos.flatMap((g, gi) =>
              gi === sel
                ? []
                : g.lines.map((l) => (
                    <NaverMapPolylineOverlay
                      key={`o${gi}-${l.key}`}
                      coords={l.coords}
                      color={color.mute}
                      width={l.mode === 'walk' ? 2 : THIN}
                      pattern={LINE[l.mode].pattern}
                      capType={LINE[l.mode].capType}
                    />
                  )),
            )}
            {current.lines.map((l) => (
              <NaverMapPolylineOverlay key={`s-${l.key}`} coords={l.coords} color={color.ink} width={LINE[l.mode].width} pattern={LINE[l.mode].pattern} capType={LINE[l.mode].capType} />
            ))}
            {current.pins.map((p) => (
              <NaverMapMarkerOverlay
                key={`${sel}-${p.key}`}
                latitude={p.at.latitude}
                longitude={p.at.longitude}
                width={p.kind === 'end' ? DOT + 6 : DOT}
                height={p.kind === 'end' ? DOT + 6 : DOT}
                anchor={{ x: 0.5, y: 0.5 }}
                caption={{ text: p.label, textSize: 13, color: color.ink, haloColor: color.paper, align: p.kind === 'end' ? 'Bottom' : 'Top' }}
                isHideCollidedCaptions={false}
                isHideCollidedMarkers={false}
                isForceShowIcon
              >
                <Shape kind={p.kind} />
              </NaverMapMarkerOverlay>
            ))}
          </NaverMapView>

          <View style={[styles.sheet, { paddingBottom: insets.bottom + space.md }]}>
            <View style={styles.segments} accessibilityRole="tablist">
              {options.map((o, i) => {
                const on = i === sel;
                const label = tagLabel(o.tags) || (o.bus ? o.bus.route_name : '택시만');
                return (
                  <Pressable
                    key={`${o.kind}-${o.bus?.route_name ?? 'taxi'}-${i}`}
                    style={({ pressed }) => [styles.segment, on && styles.segmentOn, pressed && styles.pressed]}
                    onPress={() => setPicked(i)}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: on }}
                    accessibilityLabel={`${label} ${formatWon(o.total_fare)} ${formatMinutes(o.total_minutes)}`}
                  >
                    <Text style={[styles.segLabel, on && styles.segLabelOn]}>{label}</Text>
                    <Text style={[styles.segPrice, !on && styles.segMuted]}>{formatWon(o.total_fare)}</Text>
                    <Text style={[styles.segTime, !on && styles.segMuted]}>
                      {formatMinutes(o.total_minutes)}
                      {o.bus ? ` · ${o.taxi.walk ? o.bus.route_name : `${o.bus.route_name} + 택시`}` : ' · 택시만'}
                    </Text>
                    {o.saved > 0 ? <Text style={styles.segSaving}>{formatWon(o.saved)} 아껴요</Text> : null}
                  </Pressable>
                );
              })}
            </View>
            <View style={styles.legend} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              <Text style={styles.legendText}>━ 대중교통</Text>
              <Text style={styles.legendText}>╍ 택시</Text>
              <Text style={styles.legendText}>┈ 도보</Text>
            </View>
          </View>

          <View style={[styles.close, { top: insets.top + space.sm }]}>
            <Pressable onPress={close} style={({ pressed }) => [styles.closeHit, pressed && styles.pressed]} accessibilityRole="button" accessibilityLabel="지도 닫기">
              <Text style={styles.closeText}>닫기</Text>
            </Pressable>
          </View>
        </Animated.View>
      ) : null}
    </>
  );
});

const styles = StyleSheet.create({
  root: { ...StyleSheet.absoluteFill, zIndex: 20, elevation: 20, backgroundColor: color.paper },
  dot: { width: DOT, height: DOT, borderRadius: DOT / 2, backgroundColor: color.ink, borderWidth: 2, borderColor: color.paper },
  dotHollow: { backgroundColor: color.paper, borderColor: color.ink },
  dotSquare: { borderRadius: 3 },
  dotEnd: { width: DOT + 6, height: DOT + 6, borderRadius: 3, borderColor: color.paper },
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: color.paper, borderTopWidth: hairline, borderTopColor: color.line, paddingHorizontal: space.lg, paddingTop: space.sm },
  segments: { flexDirection: 'row', gap: space.lg },
  // 선택은 색이 아니라 위쪽 굵은 선·글자 굵기로 표시한다
  segment: { flex: 1, minHeight: 44, paddingTop: space.sm, paddingBottom: space.xs, borderTopWidth: 1, borderTopColor: color.line },
  segmentOn: { borderTopWidth: 3, borderTopColor: color.ink },
  segLabel: { ...type.small, fontFamily: font.medium, color: color.mute },
  segLabelOn: { fontFamily: font.bold, color: color.ink },
  segPrice: { ...type.price, color: color.ink },
  segTime: { ...type.small, color: color.sub },
  segMuted: { color: color.mute },
  segSaving: { ...type.small, fontFamily: font.medium, color: color.saving },
  legend: { flexDirection: 'row', gap: space.md, marginTop: space.sm },
  legendText: { ...type.small, color: color.mute },
  close: { position: 'absolute', right: space.md, backgroundColor: color.paper, borderRadius: 20, borderColor: color.line, borderWidth: hairline, paddingHorizontal: space.md, minHeight: 44, justifyContent: 'center' },
  closeHit: { minHeight: 44, justifyContent: 'center' },
  pressed: { opacity: 0.6 },
  closeText: { fontFamily: font.medium, fontSize: 15, color: color.ink },
});
