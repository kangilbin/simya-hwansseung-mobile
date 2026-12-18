import { memo, useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Keyboard, Linking, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { reportFare, searchRoutes } from '../api/client';
import { formatWon } from '../api/format';
import { searchPlaces } from '../api/places';
import type { Place, PlaceHit, RouteOption, SearchResponse } from '../api/types';
import { OptionRow } from '../components/OptionRow';
import { PlaceField } from '../components/PlaceField';
import { PressableScale } from '../components/PressableScale';
import { color, hairline, space, type } from '../design/tokens';
import { type Recent, useSaved } from '../storage/saved';

type Field = 'origin' | 'dest';

function nowLabel() {
  const d = new Date();
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function RouteSearchScreen() {
  const insets = useSafeAreaInsets();
  const { saved, setHome, setWork, addRecent, clearAll } = useSaved();
  const [originText, setOriginText] = useState('');
  const [destText, setDestText] = useState('');
  const [origin, setOrigin] = useState<Place | null>(null);
  const [dest, setDest] = useState<Place | null>(null);
  const [focus, setFocus] = useState<Field | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<SearchResponse | null>(null);

  const [suggestions, setSuggestions] = useState<PlaceHit[]>([]);
  const query = focus === 'origin' ? originText : focus === 'dest' ? destText : null;

  // 입력이 멈추면 검색. 이전 요청은 취소해 늦게 온 응답이 덮어쓰지 못하게 한다.
  useEffect(() => {
    if (query === null) return; // 포커스가 없으면 제안 목록을 그리지 않는다
    const ctrl = new AbortController();
    const timer = setTimeout(() => {
      searchPlaces(query, ctrl.signal)
        .then(setSuggestions)
        .catch(() => {});
    }, 350);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [query]);

  const onOriginText = useCallback((t: string) => {
    setOriginText(t);
    setOrigin(null);
  }, []);
  const onDestText = useCallback((t: string) => {
    setDestText(t);
    setDest(null);
  }, []);
  const focusOrigin = useCallback(() => setFocus('origin'), []);
  const focusDest = useCallback(() => setFocus('dest'), []);

  const pick = useCallback(
    (p: PlaceHit) => {
      const place: Place = { name: p.name, lat: p.lat, lng: p.lng };
      if (focus === 'origin') {
        setOrigin(place);
        setOriginText(p.name);
        setFocus('dest');
      } else {
        setDest(place);
        setDestText(p.name);
        setFocus(null);
        Keyboard.dismiss();
      }
    },
    [focus],
  );

  const pickSaved = useCallback(
    (p: Place) => pick({ ...p, address: '', source: 'landmark' }),
    [pick],
  );
  const saveHome = useCallback((p: PlaceHit) => setHome({ name: p.name, lat: p.lat, lng: p.lng }), [setHome]);
  const saveWork = useCallback((p: PlaceHit) => setWork({ name: p.name, lat: p.lat, lng: p.lng }), [setWork]);

  const applyRecent = useCallback((r: Recent) => {
    setOrigin(r.origin);
    setDest(r.dest);
    setOriginText(r.origin.name);
    setDestText(r.dest.name);
    setFocus(null);
  }, []);

  const confirmClear = useCallback(() => {
    Alert.alert('저장한 정보 지우기', '집·회사와 최근 검색이 이 폰에서 지워져요.', [
      { text: '취소', style: 'cancel' },
      { text: '지우기', style: 'destructive', onPress: clearAll },
    ]);
  }, [clearAll]);

  const swap = useCallback(() => {
    setOrigin(dest);
    setDest(origin);
    setOriginText(destText);
    setDestText(originText);
  }, [origin, dest, originText, destText]);

  const ready = origin !== null && dest !== null;

  const search = useCallback(async () => {
    if (!origin || !dest) return;
    Keyboard.dismiss();
    setFocus(null);
    setLoading(true);
    setError(null);
    try {
      setResult(await searchRoutes(origin, dest));
      addRecent({ origin, dest });
    } catch (e) {
      setResult(null);
      setError(e instanceof Error ? e.message : '경로를 불러오지 못했어요');
    } finally {
      setLoading(false);
    }
  }, [origin, dest, addRecent]);

  const callTaxi = useCallback((o: RouteOption) => {
    Linking.openURL(o.taxi.deeplink).catch(() => Linking.openURL('https://t.kakao.com'));
  }, []);

  const reportTaxiFare = useCallback(
    async (o: RouteOption, actual: number) => {
      if (!dest) throw new Error('도착지를 알 수 없어요');
      await reportFare({
        origin_lat: o.taxi.from_lat,
        origin_lng: o.taxi.from_lng,
        dest_lat: dest.lat,
        dest_lng: dest.lng,
        estimated_fare: o.taxi.fare,
        actual_fare: actual,
      });
    },
    [dest],
  );

  const best = result?.options[0];
  const taxiOnly = result?.options.find((o) => o.kind === 'taxi');
  const hasSaving = best !== undefined && best.saved > 0;

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + space.lg, paddingBottom: insets.bottom + space.xxl }]}
      keyboardShouldPersistTaps="handled"
      contentInsetAdjustmentBehavior="automatic"
    >
      <View style={styles.topbar}>
        <Text style={styles.brand}>심야환승</Text>
        <Text style={styles.clock}>{nowLabel()}</Text>
      </View>

      <Text style={styles.headline}>막차 끊겼어도{'\n'}덜 내고 가요</Text>

      <View style={styles.fields}>
        <PlaceField label="출발" value={originText} placeholder="어디서 출발하세요" focused={focus === 'origin'} onChangeText={onOriginText} onFocus={focusOrigin} />
        <PlaceField label="도착" value={destText} placeholder="어디로 가세요" focused={focus === 'dest'} onChangeText={onDestText} onFocus={focusDest} />
      </View>

      <View style={styles.swapRow}>
        <PressableScale onPress={swap} pressedScale={0.94} accessibilityLabel="출발과 도착 바꾸기">
          <Text style={styles.swap}>출발·도착 바꾸기</Text>
        </PressableScale>
      </View>

      {focus !== null ? (
        <Animated.View entering={FadeIn.duration(160)}>
          {query === '' && (saved.home !== null || saved.work !== null) ? (
            <View>
              {saved.home !== null ? <SavedRow label="집" place={saved.home} onPick={pickSaved} /> : null}
              {saved.work !== null ? <SavedRow label="회사" place={saved.work} onPick={pickSaved} /> : null}
            </View>
          ) : null}
          {suggestions.map((p) => (
            <SuggestionRow key={`${p.name}-${p.lat}`} place={p} onPick={pick} onSaveHome={saveHome} onSaveWork={saveWork} />
          ))}
        </Animated.View>
      ) : null}

      <PressableScale onPress={search} style={[styles.search, ready ? null : styles.searchOff]} pressedScale={0.98} accessibilityLabel="경로 찾기">
        {loading ? <ActivityIndicator color={color.inkInverse} /> : <Text style={styles.searchText}>경로 찾기</Text>}
      </PressableScale>

      {error !== null ? <Text style={styles.error}>{error}</Text> : null}

      {result === null && focus === null && saved.recents.length > 0 ? (
        <View style={styles.recents}>
          <Text style={styles.eyebrow}>최근 검색</Text>
          {saved.recents.slice(0, 5).map((r) => (
            <RecentRow key={`${r.origin.name}>${r.dest.name}`} recent={r} onPick={applyRecent} />
          ))}
        </View>
      ) : null}

      {result !== null && best !== undefined && taxiOnly !== undefined ? (
        <Animated.View entering={FadeInDown.duration(320)} style={styles.results}>
          <Text style={styles.eyebrow}>
            {result.night_surcharge > 1 ? `심야 할증 ${Math.round((result.night_surcharge - 1) * 100)}% 적용` : '할증 없음'}
          </Text>
          {hasSaving ? (
            <Text style={styles.hero}>
              <Text style={styles.heroAccent}>{formatWon(best.saved)}</Text>
              {'\n'}아껴요
            </Text>
          ) : result.bus_in_service ? (
            <Text style={styles.hero}>이 구간은{'\n'}택시가 제일 싸요</Text>
          ) : (
            <Text style={styles.hero}>지금은 심야버스{'\n'}운행 시간이 아니에요</Text>
          )}
          <View style={styles.list}>
            {result.options.map((o, i) => (
              <OptionRow key={`${o.kind}-${o.bus?.route_name ?? 'taxi'}`} option={o} best={i === 0} onCallTaxi={callTaxi} onReportFare={reportTaxiFare} />
            ))}
          </View>
          <Text style={styles.foot}>요금은 거리·시간대로 추정한 값이라 실제와 다를 수 있습니다.</Text>
        </Animated.View>
      ) : null}

      {saved.home !== null || saved.work !== null || saved.recents.length > 0 ? (
        <PressableScale onPress={confirmClear} pressedScale={0.97} haptic={false} accessibilityLabel="저장한 정보 지우기">
          <Text style={styles.clear}>저장한 정보 지우기</Text>
        </PressableScale>
      ) : null}
    </ScrollView>
  );
}

type SuggestionProps = {
  place: PlaceHit;
  onPick: (p: PlaceHit) => void;
  onSaveHome: (p: PlaceHit) => void;
  onSaveWork: (p: PlaceHit) => void;
};

const SuggestionRow = memo(function SuggestionRow({ place, onPick, onSaveHome, onSaveWork }: SuggestionProps) {
  const press = useCallback(() => onPick(place), [onPick, place]);
  const home = useCallback(() => onSaveHome(place), [onSaveHome, place]);
  const work = useCallback(() => onSaveWork(place), [onSaveWork, place]);
  return (
    <View style={styles.suggestionWrap}>
      <PressableScale onPress={press} style={styles.suggestionMain} pressedScale={0.99} haptic={false} accessibilityLabel={place.name}>
        <View style={styles.suggestion}>
          <Text style={styles.suggestionText} numberOfLines={1}>
            {place.name}
          </Text>
          {place.address ? (
            <Text style={styles.suggestionSub} numberOfLines={1}>
              {place.address}
            </Text>
          ) : null}
        </View>
      </PressableScale>
      <PressableScale onPress={home} pressedScale={0.92} accessibilityLabel={`${place.name}을 집으로 저장`}>
        <Text style={styles.saveAction}>집</Text>
      </PressableScale>
      <PressableScale onPress={work} pressedScale={0.92} accessibilityLabel={`${place.name}을 회사로 저장`}>
        <Text style={styles.saveAction}>회사</Text>
      </PressableScale>
    </View>
  );
});

function SavedRow({ label, place, onPick }: { label: string; place: Place; onPick: (p: Place) => void }) {
  const press = useCallback(() => onPick(place), [onPick, place]);
  return (
    <PressableScale onPress={press} pressedScale={0.99} haptic={false} accessibilityLabel={`${label} ${place.name}`}>
      <View style={styles.savedRow}>
        <Text style={styles.savedLabel}>{label}</Text>
        <Text style={styles.suggestionText} numberOfLines={1}>
          {place.name}
        </Text>
      </View>
    </PressableScale>
  );
}

function RecentRow({ recent, onPick }: { recent: Recent; onPick: (r: Recent) => void }) {
  const press = useCallback(() => onPick(recent), [onPick, recent]);
  return (
    <PressableScale onPress={press} pressedScale={0.99} haptic={false} accessibilityLabel={`${recent.origin.name}에서 ${recent.dest.name}`}>
      <View style={styles.suggestion}>
        <Text style={styles.suggestionText} numberOfLines={1}>
          {recent.origin.name} → {recent.dest.name}
        </Text>
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.paper },
  content: { paddingHorizontal: space.lg },
  topbar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  brand: { ...type.body, color: color.ink },
  clock: { ...type.small, color: color.mute },
  headline: { ...type.hero, color: color.ink, marginTop: space.xl, marginBottom: space.xl },
  fields: { borderTopWidth: hairline, borderTopColor: color.line },
  swapRow: { alignItems: 'flex-end', paddingVertical: space.sm },
  swap: { ...type.small, color: color.sub, paddingVertical: space.sm },
  suggestion: { minHeight: 52, justifyContent: 'center', paddingVertical: space.sm, borderBottomWidth: hairline, borderBottomColor: color.line },
  suggestionText: { ...type.body, color: color.ink },
  suggestionSub: { ...type.small, color: color.mute },
  suggestionWrap: { flexDirection: 'row', alignItems: 'center' },
  suggestionMain: { flex: 1 },
  saveAction: { ...type.small, color: color.mute, paddingHorizontal: space.sm, paddingVertical: space.md },
  savedRow: { flexDirection: 'row', alignItems: 'center', minHeight: 52, borderBottomWidth: hairline, borderBottomColor: color.line },
  savedLabel: { ...type.label, color: color.saving, width: 44 },
  recents: { marginTop: space.xl },
  clear: { ...type.small, color: color.mute, textAlign: 'center', marginTop: space.xl, paddingVertical: space.md },
  search: { marginTop: space.lg, height: 56, borderRadius: 28, backgroundColor: color.ink, alignItems: 'center', justifyContent: 'center' },
  searchOff: { opacity: 0.35 },
  searchText: { ...type.body, color: color.inkInverse },
  error: { ...type.small, color: color.sub, marginTop: space.md },
  results: { marginTop: space.xxl },
  eyebrow: { ...type.label, color: color.mute, marginBottom: space.sm },
  hero: { ...type.title, color: color.ink, marginBottom: space.lg },
  heroAccent: { color: color.saving },
  list: { borderTopWidth: hairline, borderTopColor: color.line },
  foot: { ...type.small, color: color.mute, marginTop: space.lg },
});
