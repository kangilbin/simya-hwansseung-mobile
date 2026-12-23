import { memo, useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Keyboard, Linking, ScrollView, StyleSheet, Text, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { searchRoutes } from '../api/client';
import { searchPlaces } from '../api/places';
import type { Place, PlaceHit, RouteOption, SearchResponse } from '../api/types';
import { Hero } from '../components/Hero';
import { PlaceField } from '../components/PlaceField';
import { BaseMap } from '../components/BaseMap';
import { RouteResult } from '../components/RouteResult';
import { TAB_HEIGHT, TabBar, type Tab } from '../components/TabBar';
import { PressableScale } from '../components/PressableScale';
import { color, font, hairline, space, type } from '../design/tokens';
import { explainFailure, getCurrentFix } from '../location/locate';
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
  const { saved, setHome, setWork, clearHome, clearWork, addRecent, clearAll } = useSaved();
  const [originText, setOriginText] = useState('');
  const [destText, setDestText] = useState('');
  const [origin, setOrigin] = useState<Place | null>(null);
  const [dest, setDest] = useState<Place | null>(null);
  const [focus, setFocus] = useState<Field | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // 결과는 어떤 출발·도착에 대한 것인지 함께 저장한다
  const [found, setFound] = useState<{ origin: Place; dest: Place; data: SearchResponse } | null>(null);
  // 출발·도착이 바뀌면 이전 결과는 다른 구간의 값이라 보여주지 않는다(검색을 눌러야 다시 나온다)
  const result = found !== null && found.origin === origin && found.dest === dest ? found.data : null;
  const [tab, setTab] = useState<Tab>('search');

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

  const [locating, setLocating] = useState(false);
  const fillMyPosition = useCallback(async () => {
    Keyboard.dismiss();
    setLocating(true);
    const r = await getCurrentFix();
    setLocating(false);
    if (!r.ok) return explainFailure(r.reason);
    setOrigin({ name: '현재 위치', lat: r.fix.latitude, lng: r.fix.longitude });
    setOriginText('현재 위치');
    setFocus(null);
  }, []);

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
      setFound({ origin, dest, data: await searchRoutes(origin, dest) });
      setTab('map');
      addRecent({ origin, dest });
    } catch (e) {
      setFound(null);
      setError(e instanceof Error ? e.message : '경로를 불러오지 못했어요');
    } finally {
      setLoading(false);
    }
  }, [origin, dest, addRecent]);

  const callTaxi = useCallback((o: RouteOption) => {
    Linking.openURL(o.taxi.deeplink).catch(() => Linking.openURL('https://t.kakao.com'));
  }, []);


  return (
    <View style={styles.root}>
      <ScrollView
      style={styles.scroll}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + space.lg, paddingBottom: insets.bottom + TAB_HEIGHT + space.md }]}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.topbar}>
        <View style={styles.brandRow} accessibilityRole="header" accessibilityLabel="심야환승">
          <MaterialIcons name="nightlight-round" size={22} color={color.ink} accessible={false} />
          <Text style={styles.brand} accessible={false}>심야환승</Text>
        </View>
        <Text style={styles.clock}>{nowLabel()}</Text>
      </View>

      <Hero />

      <View style={styles.fields}>
        <PlaceField label="출발" value={originText} placeholder="어디서 출발하세요" focused={focus === 'origin'} onChangeText={onOriginText} onFocus={focusOrigin} onLocate={fillMyPosition} locating={locating} />
        <PlaceField label="도착" value={destText} placeholder="어디로 가세요" focused={focus === 'dest'} onChangeText={onDestText} onFocus={focusDest} />
      </View>

      <View style={styles.swapRow}>
        <PressableScale onPress={swap} pressedScale={0.94} accessibilityLabel="출발과 도착 바꾸기" style={styles.swapBtn}>
          <Text style={styles.swap}>출발·도착 바꾸기</Text>
        </PressableScale>
      </View>

      {focus !== null ? (
        <Animated.View entering={FadeIn.duration(160)}>
          {query === '' && (saved.home !== null || saved.work !== null) ? (
            <View>
              {saved.home !== null ? <SavedRow label="집" place={saved.home} onPick={pickSaved} onRemove={clearHome} /> : null}
              {saved.work !== null ? <SavedRow label="회사" place={saved.work} onPick={pickSaved} onRemove={clearWork} /> : null}
            </View>
          ) : null}
          {suggestions.map((p) => (
            <SuggestionRow key={`${p.name}-${p.lat}`} place={p} onPick={pick} onSaveHome={saveHome} onSaveWork={saveWork} />
          ))}
        </Animated.View>
      ) : null}

      <PressableScale onPress={search} style={styles.search} disabled={!ready || loading} pressedScale={0.98} accessibilityLabel="경로 찾기">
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

      {saved.home !== null || saved.work !== null || saved.recents.length > 0 ? (
        <PressableScale onPress={confirmClear} pressedScale={0.97} haptic={false} accessibilityLabel="저장한 정보 지우기">
          <Text style={styles.clear}>저장한 정보 지우기</Text>
        </PressableScale>
      ) : null}

      <Text style={styles.region}>서울·경기 제공</Text>
      </ScrollView>
      {/* 스크롤된 내용이 상태바(시계·배터리) 뒤로 겹쳐 보이지 않도록 상단 안전영역을 가린다 */}
      {tab === 'map' ? (
        <View style={[styles.mapTab, { bottom: TAB_HEIGHT + insets.bottom }]}>
          {result !== null && origin !== null && dest !== null ? (
            <RouteResult options={result.options} nightSurcharge={result.night_surcharge} origin={origin} dest={dest} onCallTaxi={callTaxi} onRetry={search} retrying={loading} />
          ) : (
            <BaseMap />
          )}
        </View>
      ) : null}
      <TabBar tab={tab} onChange={setTab} />
      <View pointerEvents="none" style={[styles.statusCover, { height: insets.top }]} />
    </View>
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
      <PressableScale onPress={home} pressedScale={0.92} accessibilityLabel={`${place.name}을 집으로 저장`} style={styles.saveBtn}>
        <Text style={styles.saveAction}>집</Text>
      </PressableScale>
      <PressableScale onPress={work} pressedScale={0.92} accessibilityLabel={`${place.name}을 회사로 저장`} style={styles.saveBtn}>
        <Text style={styles.saveAction}>회사</Text>
      </PressableScale>
    </View>
  );
});

type SavedRowProps = { label: string; place: Place; onPick: (p: Place) => void; onRemove: () => void };

const SavedRow = memo(function SavedRow({ label, place, onPick, onRemove }: SavedRowProps) {
  const press = useCallback(() => onPick(place), [onPick, place]);
  const remove = useCallback(
    () =>
      Alert.alert(`${label} 등록을 삭제할까요?`, place.name, [
        { text: '취소', style: 'cancel' },
        { text: '삭제', style: 'destructive', onPress: onRemove },
      ]),
    [label, place.name, onRemove],
  );
  return (
    <View style={styles.savedWrap}>
      <PressableScale onPress={press} style={styles.suggestionMain} pressedScale={0.99} haptic={false} accessibilityLabel={`${label} ${place.name}`}>
        <View style={styles.savedRow}>
          <Text style={styles.savedLabel}>{label}</Text>
          <Text style={styles.suggestionText} numberOfLines={1}>
            {place.name}
          </Text>
        </View>
      </PressableScale>
      <PressableScale onPress={remove} pressedScale={0.92} accessibilityLabel={`${label} 등록 삭제`} style={styles.removeBtn}>
        <MaterialIcons name="close" size={20} color={color.sub} accessible={false} />
      </PressableScale>
    </View>
  );
});

const RecentRow = memo(function RecentRow({ recent, onPick }: { recent: Recent; onPick: (r: Recent) => void }) {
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
});

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.paper },
  scroll: { flex: 1 },
  mapTab: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 20, elevation: 20 },
  statusCover: { position: 'absolute', top: 0, left: 0, right: 0, backgroundColor: color.paper },
  content: { paddingHorizontal: space.lg, flexGrow: 1 },
  topbar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  savedWrap: { flexDirection: 'row', alignItems: 'center' },
  removeBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  brand: { fontFamily: font.brand, fontSize: 24, lineHeight: 30, letterSpacing: -0.5, color: color.ink },
  clock: { ...type.small, color: color.mute },
  fields: { borderTopWidth: hairline, borderTopColor: color.line },
  swapRow: { alignItems: 'flex-end', paddingVertical: space.sm },
  swapBtn: { minHeight: 44, minWidth: 44, justifyContent: 'center', alignItems: 'flex-end' },   // 터치 영역 44pt
  swap: { ...type.small, color: color.sub },
  suggestion: { minHeight: 52, justifyContent: 'center', paddingVertical: space.sm, borderBottomWidth: hairline, borderBottomColor: color.line },
  suggestionText: { ...type.body, color: color.ink },
  suggestionSub: { ...type.small, color: color.mute },
  suggestionWrap: { flexDirection: 'row', alignItems: 'center' },
  suggestionMain: { flex: 1 },
  saveBtn: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },   // 터치 영역 44pt
  saveAction: { ...type.small, color: color.mute, paddingHorizontal: space.sm },
  savedRow: { flexDirection: 'row', alignItems: 'center', minHeight: 52, borderBottomWidth: hairline, borderBottomColor: color.line },
  savedLabel: { ...type.label, color: color.saving, width: 44 },
  recents: { marginTop: space.xl },
  clear: { ...type.small, color: color.mute, textAlign: 'center', marginTop: space.xl, paddingVertical: space.md },
  search: { marginTop: space.lg, height: 56, borderRadius: 28, backgroundColor: color.ink, alignItems: 'center', justifyContent: 'center' },
  searchText: { ...type.body, color: color.inkInverse },
  error: { ...type.small, color: color.sub, marginTop: space.md },
  // marginTop 'auto': 내용이 짧으면 탭 바 바로 위에, 길면 내용 끝에 붙는다
  region: { ...type.small, color: color.sub, textAlign: 'center', marginTop: 'auto', paddingTop: space.lg },
  eyebrow: { ...type.label, color: color.mute, marginBottom: space.sm },
});
