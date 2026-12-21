import { memo, useMemo } from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';
import { NaverMapMarkerOverlay, NaverMapPolylineOverlay, NaverMapView } from '@mj-studio/react-native-naver-map';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { formatMinutes, formatWon } from '../api/format';
import type { Place, RouteOption } from '../api/types';
import { color, font, hairline, space, type } from '../design/tokens';
import { PressableScale } from './PressableScale';

type Props = {
  option: RouteOption | null;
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

/** 선 모양으로 수단을 구분한다(색만으로 구분하지 않음): 대중교통 = 굵은 실선, 택시 = 굵은 점선, 도보 = 가는 점선 */
type LineStyle = { width: number; pattern?: number[]; capType: 'Round' | 'Butt' };
const LINE: Record<'transit' | 'taxi' | 'walk', LineStyle> = {
  transit: { width: 5, capType: 'Round' },
  taxi: { width: 5, pattern: [14, 10], capType: 'Butt' },
  walk: { width: 3, pattern: [2, 8], capType: 'Round' },
};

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

export const RouteMap = memo(function RouteMap({ option, origin, dest, onClose }: Props) {
  const insets = useSafeAreaInsets();

  const geo = useMemo(() => {
    if (!option || !origin || !dest) return null;
    const { bus, taxi } = option;
    const start = ll(origin.lat, origin.lng);
    const end = ll(dest.lat, dest.lng);
    const pins: Pin[] = [{ key: 's', at: start, label: '출발', kind: 'start' }];
    const lines: { key: string; coords: LatLng[]; style: LineStyle }[] = [];
    if (bus) {
      const board = ll(bus.board_lat, bus.board_lng);
      const alight = ll(bus.alight_lat, bus.alight_lng);
      lines.push({ key: 'w1', coords: [start, board], style: LINE.walk });
      lines.push({ key: 'bus', coords: bus.path.map(([la, lo]) => ll(la, lo)), style: LINE.transit });
      lines.push({ key: 'last', coords: [alight, end], style: taxi.walk ? LINE.walk : LINE.taxi });
      pins.push({ key: 'b', at: board, label: `승차 ${bus.route_name}`, kind: 'board' });
      pins.push({ key: 'a', at: alight, label: taxi.walk ? '하차' : '하차 · 택시', kind: 'alight' });
    } else {
      lines.push({ key: 'taxi', coords: [start, end], style: LINE.taxi });
    }
    pins.push({ key: 'e', at: end, label: '도착', kind: 'end' });
    const merged = mergeNearby(pins);
    return { pins: merged, lines, region: regionFor(merged.map((p) => p.at).concat(lines.flatMap((l) => l.coords))) };
  }, [option, origin, dest]);

  const title = option?.bus ? (option.taxi.walk ? option.bus.route_name : `${option.bus.route_name} + 택시`) : '택시만 타기';

  return (
    <Modal visible={option !== null} animationType="slide" onRequestClose={onClose} presentationStyle="fullScreen">
      {geo && option ? (
        <View style={styles.root}>
          <NaverMapView
            style={StyleSheet.absoluteFill}
            initialRegion={geo.region}
            isShowCompass={false}
            isShowScaleBar={false}
            isShowZoomControls={false}
            isShowLocationButton={false}
            isRotateGesturesEnabled={false}
            isTiltGesturesEnabled={false}
            logoAlign="TopLeft"
            locale="ko"
          >
            {geo.lines.map((l) => (
              <NaverMapPolylineOverlay key={l.key} coords={l.coords} color={color.ink} width={l.style.width} pattern={l.style.pattern} capType={l.style.capType} />
            ))}
            {geo.pins.map((p) => (
              <NaverMapMarkerOverlay
                key={p.key}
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
            <View style={styles.sheetRow}>
              <View style={styles.sheetText}>
                <Text style={styles.sheetTitle}>{title}</Text>
                <Text style={styles.sheetSub}>
                  {formatWon(option.total_fare)} · {formatMinutes(option.total_minutes)}
                </Text>
              </View>
              <View style={styles.legend} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                <Text style={styles.legendText}>━ 대중교통</Text>
                <Text style={styles.legendText}>╍ 택시</Text>
                <Text style={styles.legendText}>┈ 도보</Text>
              </View>
            </View>
          </View>

          <View style={[styles.close, { top: insets.top + space.sm }]}>
            <PressableScale onPress={onClose} pressedScale={0.95} accessibilityLabel="지도 닫기">
              <Text style={styles.closeText}>닫기</Text>
            </PressableScale>
          </View>
        </View>
      ) : null}
    </Modal>
  );
});

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.paper },
  dot: { width: DOT, height: DOT, borderRadius: DOT / 2, backgroundColor: color.ink, borderWidth: 2, borderColor: color.paper },
  dotHollow: { backgroundColor: color.paper, borderColor: color.ink },
  dotSquare: { borderRadius: 3 },
  dotEnd: { width: DOT + 6, height: DOT + 6, borderRadius: 3, borderColor: color.paper },
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: color.paper, borderTopWidth: hairline, borderTopColor: color.line, paddingHorizontal: space.lg, paddingTop: space.md },
  sheetRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md },
  sheetText: { flex: 1 },
  sheetTitle: { ...type.body, color: color.ink },
  sheetSub: { ...type.small, color: color.sub, marginTop: 2 },
  legend: { alignItems: 'flex-end' },
  legendText: { ...type.small, color: color.mute },
  close: { position: 'absolute', right: space.md, backgroundColor: color.paper, borderRadius: 20, borderColor: color.line, borderWidth: hairline, paddingHorizontal: space.md, minHeight: 44, justifyContent: 'center' },
  closeText: { fontFamily: font.medium, fontSize: 15, color: color.ink },
});
