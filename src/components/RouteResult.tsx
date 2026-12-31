import { MaterialIcons } from '@expo/vector-icons';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { FadeIn, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import {
  NaverMapMarkerOverlay,
  NaverMapPolylineOverlay,
  NaverMapView,
  type NaverMapViewRef,
} from '@mj-studio/react-native-naver-map';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fetchArrival } from '../api/client';
import { formatMinutes, formatWon, walkTime } from '../api/format';
import { tagLabel } from '../api/tags';
import type { BusLeg, Place, RouteOption } from '../api/types';
import { color, font, hairline, route, space, type } from '../design/tokens';
import { LocateButton } from './LocateButton';
import { BASE_MAP_PROPS } from './mapProps';
import { TAB_HEIGHT } from './TabBar';
import { onColor, transitColor } from '../design/lineColors';
import { MyLocationMarker, useMyLocation } from './MyLocation';
import { countdownSecs, fallbackText, timetableSecs, type Polled } from '../logic/arrival';
import { Eta, useRemaining } from './Countdown';
import { ScheduleSheet } from './ScheduleSheet';

type Props = {
  options: RouteOption[];
  nightSurcharge: number;
  origin: Place;
  dest: Place;
  onCallTaxi: (o: RouteOption) => void;
  onRetry: () => void;   // 택시 도로 경로를 못 받았을 때 다시 불러온다
  retrying: boolean;
};

type LatLng = { latitude: number; longitude: number };
type Mode = 'bus' | 'taxi' | 'walk';
type IconName = React.ComponentProps<typeof MaterialIcons>['name'];
type Pin = { key: string; at: LatLng; label: string; kind: 'start' | 'board' | 'alight' | 'end' };
type Line = { key: string; coords: LatLng[]; mode: Mode; tint: string };
type Focus = { at: LatLng; label: string };

const DOT = 14;
const MODE_ICON = 20;   // 구간 배지 왼쪽에 따로 놓는 수단 아이콘(걷기·버스·지하철·택시). 배지 안에 넣지 않는다
/** 택시를 타는 구간인데 네이버 길찾기 경로를 못 받은 경우(서버가 path 를 비워 보낸다). 직선을 도로처럼 그리지 않는다. */
const roadMissing = (o: RouteOption) => !o.taxi.walk && !(o.taxi.path && o.taxi.path.length > 1);
const tintOf = (leg: BusLeg) => transitColor(leg.mode, leg.route_name);   // 지하철은 호선 색, 버스는 기본 파랑
const ll = (lat: number, lng: number): LatLng => ({ latitude: lat, longitude: lng });
const toLatLngs = (path: [number, number][]) => path.map(([la, lo]) => ll(la, lo));

const PEEK = 150;   // 접힌 시트가 보이는 높이(손잡이 + 옵션 탭)
/** 선 모양으로도 수단을 구분한다(색만으로 구분하지 않음): 버스 = 실선, 택시 = 긴 점선, 도보 = 짧은 점선 */
const LINE: Record<Mode, { width: number; pattern?: number[]; capType: 'Round' | 'Butt' }> = {
  bus: { width: 7, capType: 'Round' },
  taxi: { width: 7, pattern: [14, 10], capType: 'Butt' },
  walk: { width: 8, pattern: [8, 9], capType: 'Round' },
};
const MODE_LABEL: Record<Mode, string> = { bus: '버스', taxi: '택시', walk: '도보' };

const approxMeters = (a: LatLng, b: LatLng) =>
  Math.hypot((a.latitude - b.latitude) * 111_000, (a.longitude - b.longitude) * 88_000);

const MERGE_M = 350;       // 핀을 합치는 최소 거리
const MERGE_RATIO = 0.07;  // 화면에 담기는 대각선 길이에 대한 비율

/** 가까운 지점의 라벨이 서로 가리지 않도록 하나로 합친다 */
function mergeNearby(pins: Pin[], meters: number): Pin[] {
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

function regionFor(points: LatLng[]) {
  const lats = points.map((p) => p.latitude);
  const lngs = points.map((p) => p.longitude);
  const minLat = Math.min(...lats), maxLat = Math.max(...lats);
  const minLng = Math.min(...lngs), maxLng = Math.max(...lngs);
  const dLat = Math.max(maxLat - minLat, 0.004);
  const dLng = Math.max(maxLng - minLng, 0.004);
  // 지도 라이브러리의 Region 은 중심이 아니라 남서쪽 모서리 + 크기다. 아래·좌우 15%, 위는 검색 바에 가려지지 않게 30% 여백을 둔다.
  return {
    latitude: minLat - dLat * 0.15,
    longitude: minLng - dLng * 0.15,
    latitudeDelta: dLat * 1.45,
    longitudeDelta: dLng * 1.3,
  };
}

/** 옵션 하나를 지도에 그릴 선·마커로 바꾼다. 택시 구간은 실제 도로 경로가 있으면 그것을 쓴다. */
function geoFor(option: RouteOption, origin: Place, dest: Place) {
  const { bus, bus2, taxi } = option;
  const start = ll(origin.lat, origin.lng);
  const end = ll(dest.lat, dest.lng);
  const pins: Pin[] = [{ key: 's', at: start, label: '출발', kind: 'start' }];
  const lines: Line[] = [];
  const noRoad = roadMissing(option);
  // 지도가 넓게 잡힐수록 라벨이 겹치므로, 핀을 합치는 거리를 화면에 담기는 범위에 비례해 늘린다
  const shown = [start, end, ...(bus ? toLatLngs(bus.path) : []), ...(bus2 ? toLatLngs(bus2.path) : [])];
  const mergeM = Math.max(MERGE_M, approxMeters(
    ll(Math.min(...shown.map((p) => p.latitude)), Math.min(...shown.map((p) => p.longitude))),
    ll(Math.max(...shown.map((p) => p.latitude)), Math.max(...shown.map((p) => p.longitude))),
  ) * MERGE_RATIO);
  if (bus) {
    const board = ll(bus.board_lat, bus.board_lng);
    lines.push({ key: 'w1', coords: [start, board], mode: 'walk', tint: route.walk });
    lines.push({ key: 'bus', coords: toLatLngs(bus.path), mode: 'bus', tint: tintOf(bus) });
    pins.push({ key: 'b', at: board, label: `${bus.route_name} 승차`, kind: 'board' });
    let last = bus;
    if (bus2) {
      const mid = ll(bus.alight_lat, bus.alight_lng);
      const board2 = ll(bus2.board_lat, bus2.board_lng);
      lines.push({ key: 'w2', coords: [mid, board2], mode: 'walk', tint: route.walk });
      lines.push({ key: 'bus2', coords: toLatLngs(bus2.path), mode: 'bus', tint: tintOf(bus2) });
      // 내린 곳과 갈아타는 곳이 가까우면 핀 하나만 둔다(둘 다 두면 합쳐질 때 노선 이름이 두 번 나온다)
      if (approxMeters(mid, board2) < mergeM) pins.push({ key: 'm', at: board2, label: `환승 · ${bus2.route_name}`, kind: 'board' });
      else {
        pins.push({ key: 'm', at: mid, label: `환승 · ${bus2.route_name}`, kind: 'board' });
        pins.push({ key: 'b2', at: board2, label: `${bus2.route_name} 승차`, kind: 'board' });
      }
      last = bus2;
    }
    const alight = ll(last.alight_lat, last.alight_lng);
    if (taxi.walk) lines.push({ key: 'last', coords: [alight, end], mode: 'walk', tint: route.walk });
    else if (!noRoad) lines.push({ key: 'last', coords: toLatLngs(taxi.path ?? []), mode: 'taxi', tint: route.taxi });
    pins.push({ key: 'a', at: alight, label: taxi.walk ? '하차' : '하차 · 택시', kind: 'alight' });
  } else if (taxi.walk) {
    lines.push({ key: 'walk', coords: [start, end], mode: 'walk', tint: route.walk });   // 1km 이내라 걷기만 한다
  } else {
    if (!noRoad) lines.push({ key: 'taxi', coords: toLatLngs(taxi.path ?? []), mode: 'taxi', tint: route.taxi });
  }
  pins.push({ key: 'e', at: end, label: '도착', kind: 'end' });
  const all = [...lines.flatMap((l) => l.coords), ...pins.map((p) => p.at)];   // 선이 없어도 출발·도착이 화면에 들어오게
  return { pins: mergeNearby(pins, mergeM), lines, region: regionFor(all) };
}

function Shape({ kind }: { kind: Pin['kind'] }) {
  return <View style={[styles.dot, kind === 'start' && styles.dotHollow, kind === 'alight' && styles.dotSquare, kind === 'end' && styles.dotEnd]} />;
}

/** 안내 목록의 한 줄. 누르면 지도가 그 위치로 움직인다. */
const Stop = memo(function Stop({
  title, sub, at, mode, tone, strong, onFocus, last,
}: {
  title: string; sub?: string; at: LatLng; mode: Mode; tone?: string; strong?: boolean; last?: boolean;
  onFocus: (at: LatLng, label: string) => void;
}) {
  const tint = tone ?? route[mode];
  const press = useCallback(() => onFocus(at, title), [onFocus, at, title]);
  return (
    <Pressable onPress={press} style={({ pressed }) => [styles.stop, pressed && styles.pressed]} accessibilityRole="button" accessibilityLabel={`${title} 위치 보기`}>
      <View style={styles.rail}>
        <View style={[styles.railDot, strong && styles.railDotStrong, { borderColor: tint }]} />
        {last ? null : <View style={[styles.railLine, { backgroundColor: tint }]} />}
      </View>
      <View style={styles.stopBody}>
        <Text style={[styles.stopTitle, strong && styles.stopTitleStrong]}>{title}</Text>
        {sub ? <Text style={styles.stopSub}>{sub}</Text> : null}
      </View>
    </Pressable>
  );
});

/** 구간(걷기·버스·택시) 설명. 왼쪽 선 색이 수단 색이다. */
function Leg({ mode, tone, icon, children, badge, aside }: { mode: Mode; tone?: string; icon: IconName; badge: string; aside?: React.ReactNode; children?: React.ReactNode }) {
  const tint = tone ?? route[mode];
  return (
    <View style={styles.leg}>
      <View style={styles.rail}>
        <View style={[styles.railLine, styles.railLineFull, { backgroundColor: tint }]} />
      </View>
      <View style={styles.legBody}>
        <View style={styles.badgeRow}>
          <MaterialIcons name={icon} size={MODE_ICON} color={tint} accessible={false} />
          <View style={[styles.badge, { backgroundColor: tint }]}>
            <Text style={[styles.badgeText, { color: onColor(tint) }]}>{badge}</Text>
          </View>
          {aside}
        </View>
        {children}
      </View>
    </View>
  );
}

export const RouteResult = memo(function RouteResult({ options, nightSurcharge, origin, dest, onCallTaxi, onRetry, retrying }: Props) {
  const insets = useSafeAreaInsets();
  const { height: winH } = useWindowDimensions();
  // 지도 탭 영역의 높이(화면 - 하단 탭). 시트는 이 안에서 세 단계로 멈춘다: 접힘 / 중간 / 펼침
  const areaH = winH - TAB_HEIGHT - insets.bottom;
  const full = Math.round(areaH * 0.88);
  const mid = Math.round(areaH * 0.5);
  const snaps = [full - PEEK, full - mid, 0];   // 시트 translateY: 접힘, 중간, 펼침
  const y = useSharedValue(full - mid);
  const startY = useSharedValue(0);
  const idx = useSharedValue(1);   // 현재 단계(0 접힘, 1 중간, 2 펼침)
  const mapRef = useRef<NaverMapViewRef>(null);
  const [sel, setSel] = useState(0);
  const [focus, setFocus] = useState<Focus | null>(null);
  const [expanded, setExpanded] = useState(false);   // 시트가 끝까지 펼쳐졌는가
  const me = useMyLocation(mapRef);

  const geos = useMemo(() => options.map((o) => geoFor(o, origin, dest)), [options, origin, dest]);
  const option = options[sel] ?? options[0];
  const geo = geos[sel] ?? geos[0];
  const [initialRegion] = useState(() => geos[0].region);
  const { bus, bus2, taxi } = option;
  const lastBus = bus2 ?? bus;
  const walkOnly = taxi.walk === true;

  const snapTo = (i: number) => {
    idx.set(i);
    setExpanded(i === 2);
    y.set(withTiming(snaps[i], { duration: 240 }));
  };
  const cycle = () => snapTo((idx.get() + 1) % 3);
  const expand = () => snapTo(Math.min(2, idx.get() + 1));
  const collapse = () => snapTo(Math.max(0, idx.get() - 1));

  // 시트를 끄는 제스처. 손잡이·옵션 탭은 항상, 목록 부분은 시트가 끝까지 펼쳐지기 전까지만 끌린다
  // (펼쳐진 뒤에는 목록 부분의 세로 드래그가 스크롤이 된다).
  const makeDrag = (enabled: boolean) =>
    Gesture.Pan()
      .enabled(enabled)
      .onStart(() => {
        startY.set(y.get());
      })
      .onUpdate((e) => {
        y.set(Math.min(Math.max(startY.get() + e.translationY, 0), full - PEEK));
      })
      .onEnd((e) => {
        // 손을 뗀 위치에 속도를 더해 가장 가까운 단계로 붙인다
        const projected = y.get() + e.velocityY * 0.12;
        let best = 0;
        for (let i = 1; i < 3; i++) {
          if (Math.abs(projected - snaps[i]) < Math.abs(projected - snaps[best])) best = i;
        }
        y.set(withTiming(snaps[best], { duration: 220 }));
        idx.set(best);
        scheduleOnRN(setExpanded, best === 2);
      });
  const headDrag = makeDrag(true);
  const bodyDrag = makeDrag(!expanded);

  const sheetAnim = useAnimatedStyle(() => ({ transform: [{ translateY: y.get() }] }));

  const choose = (i: number) => {
    setSel(i);
    setFocus(null);
    mapRef.current?.animateRegionTo({ ...geos[i].region, duration: 350 });
  };

  const focusOn = (at: LatLng, label: string) => {
    setFocus({ at, label });
    mapRef.current?.animateCameraTo({ ...at, zoom: 16, duration: 350 });
  };
  // 지도 크기가 정해진 뒤에 전체 경로가 한 화면에 들어오도록 다시 맞춘다
  const onMapReady = () => {
    mapRef.current?.animateRegionTo({ ...geos[0].region, duration: 0 });
  };
  const fitAll = () => {
    setFocus(null);
    mapRef.current?.animateRegionTo({ ...geo.region, duration: 350 });
  };
  const call = () => onCallTaxi(option);

  const start = ll(origin.lat, origin.lng);
  const end = ll(dest.lat, dest.lng);

  return (
    <Animated.View entering={FadeIn.duration(180)} style={styles.root}>
        <NaverMapView
          ref={mapRef}
          style={StyleSheet.absoluteFill}
          mapPadding={{ bottom: mid }}
          initialRegion={initialRegion}
          onInitialized={onMapReady}
          {...BASE_MAP_PROPS}
        >
          {geo.lines.map((l) => (
            <NaverMapPolylineOverlay
              key={`${sel}-${l.key}`}
              coords={l.coords}
              color={l.tint}
              width={LINE[l.mode].width}
              pattern={LINE[l.mode].pattern}
              capType={LINE[l.mode].capType}
            />
          ))}
          {geo.pins.map((p) => (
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
          {me.fix ? <MyLocationMarker fix={me.fix} /> : null}
          {focus ? (
            <NaverMapMarkerOverlay
              key={`focus-${focus.at.latitude}-${focus.at.longitude}`}
              latitude={focus.at.latitude}
              longitude={focus.at.longitude}
              width={DOT + 8}
              height={DOT + 8}
              anchor={{ x: 0.5, y: 0.5 }}
              caption={{ text: focus.label, textSize: 14, color: color.ink, haloColor: color.paper, align: 'Top' }}
              isHideCollidedCaptions={false}
              isHideCollidedMarkers={false}
              isForceShowIcon
            >
              <View style={styles.focusDot} />
            </NaverMapMarkerOverlay>
          ) : null}
        </NaverMapView>

        <Pressable
          onPress={fitAll}
          style={({ pressed }) => [styles.fit, { top: insets.top + space.sm }, pressed && styles.pressed]}
          accessibilityRole="button"
          accessibilityLabel="전체 경로 보기"
        >
          <Text style={styles.fitText}>전체 경로</Text>
        </Pressable>

        <Animated.View style={[styles.locateWrap, { bottom: full + space.md }, sheetAnim]}>
          <LocateButton floating onPress={me.press} loading={me.loading} active={me.fix !== null} label="내 위치 보기" />
        </Animated.View>

      <Animated.View style={[styles.sheet, { height: full }, sheetAnim]}>
        <GestureDetector gesture={headDrag}>
          <View>
            <Pressable
              onPress={cycle}
              style={styles.handleHit}
              accessibilityRole="adjustable"
              accessibilityLabel="상세 안내 높이"
              accessibilityActions={[{ name: 'increment', label: '더 크게' }, { name: 'decrement', label: '더 작게' }]}
              onAccessibilityAction={(e) => (e.nativeEvent.actionName === 'increment' ? expand() : collapse())}
            >
              <View style={styles.handle} />
            </Pressable>
        <View style={styles.segments} accessibilityRole="tablist">
          {options.map((o, i) => {
            const on = i === sel;
            const label = o.taxi.walk && !o.bus ? '도보' : tagLabel(o.tags) || (o.bus ? o.bus.route_name : '택시만');
            return (
              <Pressable
                key={`${o.kind}-${i}`}
                style={({ pressed }) => [styles.segment, on && styles.segmentOn, pressed && styles.pressed]}
                onPress={() => choose(i)}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                accessibilityLabel={`${label} ${formatWon(o.total_fare)} ${formatMinutes(o.total_minutes)}`}
              >
                <Text style={[styles.segLabel, on && styles.segLabelOn]}>{label}</Text>
                <Text style={[styles.segPrice, !on && styles.segMuted]}>{formatWon(o.total_fare)}</Text>
                <Text style={[styles.segTime, !on && styles.segMuted]}>{formatMinutes(o.total_minutes)}</Text>
                {o.saved > 0 ? <Text style={styles.segSaving}>택시보다 {formatWon(o.saved)} 절약</Text> : null}
              </Pressable>
            );
          })}
        </View>
          </View>
        </GestureDetector>

        <GestureDetector gesture={bodyDrag}>
        <View style={styles.steps}>
        <ScrollView key={sel} scrollEnabled={expanded} contentContainerStyle={{ paddingBottom: space.lg }} showsVerticalScrollIndicator={false}>
          <Stop title={origin.name || '출발'} sub="출발" at={start} mode={bus || walkOnly ? 'walk' : 'taxi'} strong onFocus={focusOn} />

          {bus ? (
            <>
              <Leg mode="walk" icon="directions-walk" badge={MODE_LABEL.walk}>
                <Text style={styles.legText}>{bus.board}까지 {bus.walk_m}m · {walkTime(bus.walk_m)}</Text>
              </Leg>
              <TransitBlock leg={bus} onFocus={focusOn} />
              {bus2 ? (
                <>
                  <Stop title={bus.alight} sub={`${bus.route_name} 하차 · 환승`} at={ll(bus.alight_lat, bus.alight_lng)} mode="walk" strong onFocus={focusOn} />
                  <Leg mode="walk" icon="directions-walk" badge={MODE_LABEL.walk}>
                    <Text style={styles.legText}>환승 · {bus2.board}까지 {bus2.walk_m}m · {walkTime(bus2.walk_m)}</Text>
                  </Leg>
                  <TransitBlock leg={bus2} later onFocus={focusOn} />
                </>
              ) : null}
              {lastBus ? (
                <Stop
                  title={lastBus.alight}
                  sub={`${lastBus.route_name} 하차${lastBus.alight_note ? ` · ${lastBus.alight_note}` : ''}`}
                  at={ll(lastBus.alight_lat, lastBus.alight_lng)}
                  mode={walkOnly ? 'walk' : 'taxi'}
                  strong
                  onFocus={focusOn}
                />
              ) : null}
              {walkOnly ? (
                <Leg mode="walk" icon="directions-walk" badge={MODE_LABEL.walk}>
                  <Text style={styles.legText}>
                    {taxi.distance_m}m · 약 {formatMinutes(taxi.minutes)}
                  </Text>
                </Leg>
              ) : (
                <TaxiLeg option={option} onCall={call} onRetry={onRetry} retrying={retrying} />
              )}
            </>
          ) : walkOnly ? (
            <Leg mode="walk" icon="directions-walk" badge={MODE_LABEL.walk}>
              <Text style={styles.legText}>
                {taxi.distance_m}m · 약 {formatMinutes(taxi.minutes)}
              </Text>
            </Leg>
          ) : (
            <TaxiLeg option={option} onCall={call} onRetry={onRetry} retrying={retrying} />
          )}
          <Stop title={dest.name || '도착'} sub="도착" at={end} mode="taxi" strong last onFocus={focusOn} />
          {/* 길찾기 API 요금을 받으면 안내가 필요 없다. 직접 추정했을 때만 알린다 */}
          {!walkOnly && !taxi.exact ? (
            <Text style={styles.foot}>
              {nightSurcharge > 1 ? `심야 할증 ${Math.round((nightSurcharge - 1) * 100)}% 적용 · ` : ''}택시 요금은 거리·시간대로 추정한 값이라 실제와 다를 수 있습니다.
            </Text>
          ) : null}
        </ScrollView>
        </View>
        </GestureDetector>
      </Animated.View>
    </Animated.View>
  );
});

/** 배지 옆에 줄어드는 카운트다운으로 보여줄 남은 초들(첫 차량, 다음 차량). 지하철은 시간표, 서울 버스는 실시간. 환승 후 구간은 보여주지 않는다. */
type TransitProps = { leg: BusLeg; later?: boolean; onFocus: (at: LatLng, label: string) => void };

/** 실시간 도착이 있는 구간은 30초마다 도착 정보를 다시 받아 카운트다운을 바로잡는다. 새 값이 오면(남은 초가 바뀌면) 안쪽 컴포넌트가 처음부터 다시 센다. */
function TransitBlock({ leg, later = false, onFocus }: TransitProps) {
  // 열린 시간표 시트·펼친 경유 정류장은 도착 값이 바뀌어 안쪽이 다시 시작해도 유지돼야 하므로 여기서 들고 있는다
  const [showStops, setShowStops] = useState(false);
  const [showTable, setShowTable] = useState(false);
  const [polled, setPolled] = useState<Polled | null>(null);
  const pollable = !later && !!leg.live && !!leg.board_stop_id && !!leg.route_id;
  useEffect(() => {
    if (!pollable) return;
    let alive = true;
    const id = setInterval(async () => {
      const a = await fetchArrival(leg.board_stop_id!, leg.route_id!, leg.alight_stop_id);
      if (alive && a?.live) setPolled({ leg, sec1: a.sec1, sec2: a.sec2, note: a.note });
    }, 30_000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [leg, pollable]);
  const secs = countdownSecs(leg, later, polled);
  return (
    <>
      <TransitInner
        key={secs.join(',')} leg={leg} later={later} secs={secs} note={fallbackText(leg, later, polled)} onFocus={onFocus}
        showStops={showStops} setShowStops={setShowStops} showTable={showTable} setShowTable={setShowTable}
      />
      {/* 지하철 시간표 창은 실시간 값과 따로 센다. 새 검색 결과(시간표 값이 달라짐)가 오면 다시 시작한다 */}
      {leg.mode === 'subway' ? (
        <SubwaySheet key={`${leg.route_id}-${leg.eta_sec}-${leg.next_times?.join()}`} leg={leg} later={later} visible={showTable} onClose={() => setShowTable(false)} />
      ) : null}
    </>
  );
}

function SubwaySheet({ leg, later, visible, onClose }: { leg: BusLeg; later: boolean; visible: boolean; onClose: () => void }) {
  const [since] = useState(() => Date.now());
  const lefts = useRemaining(timetableSecs(leg, later), since);
  return <ScheduleSheet leg={leg} tone={tintOf(leg)} later={later} lefts={lefts} visible={visible} onClose={onClose} />;
}

type TransitInnerProps = TransitProps & {
  later: boolean; secs: number[]; note: string;
  showStops: boolean; setShowStops: (v: boolean | ((p: boolean) => boolean)) => void;
  showTable: boolean; setShowTable: (v: boolean) => void;
};

function TransitInner({ leg, later, secs, note, onFocus, showStops, setShowStops, showTable, setShowTable }: TransitInnerProps) {
  const tone = tintOf(leg);
  const lefts = useRemaining(secs);        // 지나간 차는 0 이하라 걸러서 다음 차로 넘어간다
  const coming = lefts.filter((s) => s > 0);
  // 지하철 남은 시간(또는 도착 문구)이 어디서 온 값인지
  const source = leg.mode !== 'subway' || later ? '' : leg.live ? '실시간' : secs.length > 0 ? '시간표 기준' : '';
  return (
    <>
      <Stop title={leg.board} sub={`${leg.route_name} 승차${leg.direction ? ` · ${leg.direction} 방면` : ''}`} at={ll(leg.board_lat, leg.board_lng)} mode="bus" tone={tone} strong onFocus={onFocus} />
      <Leg mode="bus" tone={tone} icon={leg.mode === 'subway' ? 'train' : 'directions-bus'} badge={`${leg.mode === 'subway' ? '지하철' : MODE_LABEL.bus} ${leg.route_name}`}
        aside={
          secs.length > 0 ? (
            <Text style={styles.countdown} numberOfLines={1}>
              {coming.length === 0 ? (
                <Text style={styles.countdownNext}>도착 정보 갱신 중</Text>
              ) : (
                <>
                  <Eta sec={coming[0]} />
                  {source ? <Text style={styles.source}>{`  ${source}`}</Text> : null}
                  {leg.live && coming[1] ? <Text style={styles.countdownNext}>{'  다음 '}<Eta sec={coming[1]} /></Text> : null}
                </>
              )}
            </Text>
          ) : null
        }
      >
        <Text style={styles.legText}>
          {leg.stops}개 정류장 · {formatMinutes(leg.minutes)}{leg.interval_min ? ` · 배차 간격 약 ${leg.interval_min}분` : ''}
        </Text>
        <View style={styles.arrivalRow}>
          {secs.length === 0 && note ? (
            <Text style={styles.arrival}>{note}{source ? <Text style={styles.source}>{`  ${source}`}</Text> : null}</Text>
          ) : <View />}
          <Pressable
            onPress={() => setShowTable(true)}
            style={({ pressed }) => [styles.tableBtn, pressed && styles.pressed]}
            hitSlop={{ top: 6, bottom: 6, left: 8, right: 8 }}
            accessibilityRole="button"
            accessibilityLabel={`${leg.route_name} 시간표 보기`}
          >
            <MaterialIcons name="schedule" size={16} color={color.ink} accessible={false} />
            <Text style={styles.tableBtnText}>시간표</Text>
          </Pressable>
        </View>
        {leg.mode === 'subway' ? null : <ScheduleSheet leg={leg} tone={tone} later={later} lefts={lefts} visible={showTable} onClose={() => setShowTable(false)} />}
        {leg.alt_routes.length > 0 ? (
          <View style={styles.alts} accessibilityLabel={`같은 구간 다른 노선 ${leg.alt_routes.join(', ')}`}>
            <Text style={styles.altLabel}>같은 구간 다른 노선</Text>
            {leg.alt_routes.map((n) => (
              <View key={n} style={styles.altChip}>
                <Text style={styles.altChipText}>{n}</Text>
              </View>
            ))}
          </View>
        ) : null}
        {leg.stop_list.length > 2 ? (
          <Pressable onPress={() => setShowStops((v) => !v)} style={({ pressed }) => [styles.toggle, pressed && styles.pressed]} accessibilityRole="button" accessibilityState={{ expanded: showStops }}>
            <Text style={styles.toggleText}>{showStops ? '경유 정류장 접기' : '경유 정류장 보기'}</Text>
          </Pressable>
        ) : null}
      </Leg>
      {showStops
        ? leg.stop_list.slice(1, -1).map((s, i) => <Stop key={`${i}-${s.name}`} title={s.name} at={ll(s.lat, s.lng)} mode="bus" tone={tone} onFocus={onFocus} />)
        : null}
    </>
  );
}

function TaxiLeg({ option, onCall, onRetry, retrying }: { option: RouteOption; onCall: () => void; onRetry: () => void; retrying: boolean }) {
  const { taxi } = option;
  return (
    <Leg mode="taxi" icon="local-taxi" badge={`${MODE_LABEL.taxi} ${formatWon(taxi.fare)}`}>
      <Text style={styles.legText}>
        {Math.round(taxi.distance_m / 100) / 10}km · 약 {formatMinutes(taxi.minutes)}
      </Text>
      {roadMissing(option) ? (
        <View style={styles.notice} accessibilityLiveRegion="polite">
          <Text style={styles.noticeText}>정확한 경로를 불러오지 못했어요</Text>
          <Pressable
            onPress={onRetry}
            disabled={retrying}
            style={({ pressed }) => [styles.retry, pressed && styles.pressed]}
            accessibilityRole="button"
            accessibilityLabel="택시 경로 새로고침"
            accessibilityState={{ disabled: retrying, busy: retrying }}
          >
            {retrying ? <ActivityIndicator size="small" color={color.ink} /> : <MaterialIcons name="refresh" size={20} color={color.ink} accessible={false} />}
            <Text style={styles.retryText}>새로고침</Text>
          </Pressable>
        </View>
      ) : null}
      <Pressable onPress={onCall} style={({ pressed }) => [styles.cta, pressed && styles.pressed]} accessibilityRole="button" accessibilityLabel="카카오 T 호출">
        <Text style={styles.ctaText}>카카오 T로 택시 부르기</Text>
      </Pressable>
    </Leg>
  );
}

const RAIL = 28;
const styles = StyleSheet.create({
  root: { ...StyleSheet.absoluteFill, zIndex: 20, elevation: 20, backgroundColor: color.paper },
  dot: { width: DOT, height: DOT, borderRadius: DOT / 2, backgroundColor: color.ink, borderWidth: 2, borderColor: color.paper },
  dotHollow: { backgroundColor: color.paper, borderColor: color.ink },
  dotSquare: { borderRadius: 3 },
  dotEnd: { width: DOT + 6, height: DOT + 6, borderRadius: 3 },
  focusDot: { width: DOT + 8, height: DOT + 8, borderRadius: (DOT + 8) / 2, backgroundColor: color.paper, borderWidth: 4, borderColor: color.ink },
  fit: { position: 'absolute', right: space.md, minHeight: 44, borderRadius: 22, backgroundColor: color.paper, borderWidth: hairline, borderColor: color.line, paddingHorizontal: space.md, alignItems: 'center', justifyContent: 'center' },
  fitText: { ...type.small, fontFamily: font.medium, color: color.ink },
  locateWrap: { position: 'absolute', right: space.md },
  handleHit: { height: 28, alignItems: 'center', justifyContent: 'center' },
  handle: { width: 44, height: 5, borderRadius: 3, backgroundColor: color.line },
  pressed: { opacity: 0.6 },

  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: color.paper, borderTopLeftRadius: 20, borderTopRightRadius: 20, borderTopWidth: hairline, borderTopColor: color.line, paddingHorizontal: space.lg, elevation: 8, shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 8, shadowOffset: { width: 0, height: -2 } },
  segments: { flexDirection: 'row', gap: space.lg },
  segment: { flex: 1, minHeight: 44, paddingTop: space.sm, paddingBottom: space.xs, borderTopWidth: 1, borderTopColor: color.line },
  segmentOn: { borderTopWidth: 3, borderTopColor: color.ink },
  segLabel: { ...type.small, fontFamily: font.medium, color: color.mute },
  segLabelOn: { fontFamily: font.bold, color: color.ink },
  segPrice: { ...type.price, color: color.ink },
  segTime: { ...type.small, color: color.sub },
  segMuted: { color: color.mute },
  segSaving: { ...type.small, fontFamily: font.medium, color: color.saving },
  steps: { flex: 1, marginTop: space.sm },

  stop: { flexDirection: 'row', minHeight: 44, paddingVertical: space.xs },
  rail: { width: RAIL, alignItems: 'center' },
  railDot: { width: 14, height: 14, borderRadius: 7, borderWidth: 3, backgroundColor: color.paper, marginTop: 5, zIndex: 1 },
  railDotStrong: { width: 16, height: 16, borderRadius: 8, borderWidth: 4, marginTop: 4 },
  railLine: { position: 'absolute', top: 22, bottom: -8, width: 4, borderRadius: 2 },
  railLineFull: { top: 0, bottom: 0 },
  stopBody: { flex: 1, paddingBottom: space.xs },
  stopTitle: { ...type.small, fontSize: 15, lineHeight: 22, color: color.ink },
  stopTitleStrong: { fontFamily: font.bold },
  stopSub: { ...type.small, color: color.sub },

  leg: { flexDirection: 'row', minHeight: 44 },
  legBody: { flex: 1, paddingVertical: space.sm, paddingBottom: space.md, alignItems: 'flex-start' },
  badgeRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  badge: { borderRadius: 6, paddingHorizontal: space.sm, paddingVertical: 2 },
  badgeText: { ...type.label, color: color.inkInverse },
  arrivalRow: { alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm, marginTop: space.xs },
  arrival: { ...type.small, color: color.sub, flexShrink: 1 },
  countdown: { ...type.label, flexShrink: 1 },
  countdownNext: { color: color.sub },
  source: { ...type.small, fontSize: 12, color: color.sub },
  tableBtn: { minHeight: 32, borderWidth: 1, borderColor: color.sub, borderRadius: 16, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 6 },
  tableBtnText: { ...type.small, fontFamily: font.medium, color: color.ink },
  legText: { ...type.small, color: color.sub, marginTop: space.xs },
  alts: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.xs, marginTop: space.sm },
  altLabel: { ...type.small, color: color.mute, marginRight: space.xs },
  altChip: { borderRadius: 6, borderWidth: 1, borderColor: route.bus, paddingHorizontal: space.sm, paddingVertical: 1 },
  altChipText: { ...type.label, color: route.bus },
  toggle: { minHeight: 44, justifyContent: 'center' },
  toggleText: { ...type.small, fontFamily: font.medium, color: color.ink, textDecorationLine: 'underline' },
  notice: { marginTop: space.sm, alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm },
  noticeText: { ...type.small, color: color.sub, flexShrink: 1 },
  retry: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: space.sm },
  retryText: { ...type.body, color: color.ink },
  cta: { marginTop: space.sm, minHeight: 48, alignSelf: 'stretch', borderRadius: 24, borderWidth: hairline, borderColor: color.ink, alignItems: 'center', justifyContent: 'center' },
  ctaText: { ...type.body, color: color.ink },
  foot: { ...type.small, color: color.mute, marginTop: space.md },
});
