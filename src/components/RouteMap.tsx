import { memo, useCallback, useMemo, useRef } from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';
import MapView, { type LatLng, Marker, Polyline } from 'react-native-maps';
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

type Pin = { key: string; at: LatLng; label: string; kind: 'start' | 'board' | 'alight' | 'end' };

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
const LINE = {
  transit: { strokeWidth: 5, lineCap: 'round' as const },
  taxi: { strokeWidth: 5, lineDashPattern: [12, 9] },
  walk: { strokeWidth: 3, lineDashPattern: [2, 7], lineCap: 'round' as const },
};

function Tag({ label, below = false }: { label: string; below?: boolean }) {
  return (
    <View style={[styles.tag, below && styles.tagBelow]}>
      <Text style={styles.tagText}>{label}</Text>
    </View>
  );
}

function PinView({ pin }: { pin: Pin }) {
  return (
    <View style={styles.pin} accessible accessibilityLabel={pin.label}>
      {pin.kind !== 'end' ? <Tag label={pin.label} /> : null}
      <View style={[styles.dot, pin.kind === 'start' && styles.dotHollow, pin.kind === 'alight' && styles.dotSquare, pin.kind === 'end' && styles.dotEnd]} />
      {/* 도착 라벨은 점 아래에 둬서 바로 위의 하차 라벨과 겹치지 않게 한다 */}
      {pin.kind === 'end' ? <Tag label={pin.label} below /> : null}
    </View>
  );
}

export const RouteMap = memo(function RouteMap({ option, origin, dest, onClose }: Props) {
  const insets = useSafeAreaInsets();
  const ref = useRef<MapView>(null);

  const geo = useMemo(() => {
    if (!option || !origin || !dest) return null;
    const { bus, taxi } = option;
    const start = ll(origin.lat, origin.lng);
    const end = ll(dest.lat, dest.lng);
    const pins: Pin[] = [{ key: 's', at: start, label: '출발', kind: 'start' }];
    const lines: { key: string; coords: LatLng[]; style: object }[] = [];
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
    return { pins: merged, lines, all: merged.map((p) => p.at).concat(lines.flatMap((l) => l.coords)) };
  }, [option, origin, dest]);

  const fit = useCallback(() => {
    if (!geo) return;
    ref.current?.fitToCoordinates(geo.all, {
      edgePadding: { top: insets.top + 72, right: 56, bottom: insets.bottom + 168, left: 56 },
      animated: false,
    });
  }, [geo, insets.top, insets.bottom]);

  const title = option?.bus ? (option.taxi.walk ? option.bus.route_name : `${option.bus.route_name} + 택시`) : '택시만 타기';

  return (
    <Modal visible={option !== null} animationType="slide" onRequestClose={onClose} presentationStyle="fullScreen">
      {geo && option ? (
        <View style={styles.root}>
          <MapView
            ref={ref}
            style={StyleSheet.absoluteFill}
            onMapReady={fit}
            onLayout={fit}
            userInterfaceStyle="light"
            showsPointsOfInterests={false}
            toolbarEnabled={false}
            rotateEnabled={false}
            pitchEnabled={false}
          >
            {geo.lines.map((l) => (
              <Polyline key={l.key} coordinates={l.coords} strokeColor={color.ink} {...l.style} />
            ))}
            {geo.pins.map((p) => (
              <Marker key={p.key} coordinate={p.at} anchor={{ x: 0.5, y: p.kind === 'end' ? 0 : 1 }} tracksViewChanges={false}>
                <PinView pin={p} />
              </Marker>
            ))}
          </MapView>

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

const DOT = 14;
const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.paper },
  pin: { alignItems: 'center' },
  tag: { backgroundColor: color.paper, borderColor: color.ink, borderWidth: hairline, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3, marginBottom: 3 },
  tagBelow: { marginBottom: 0, marginTop: 3 },
  tagText: { ...type.label, color: color.ink, letterSpacing: 0 },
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
