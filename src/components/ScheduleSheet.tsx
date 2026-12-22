import { MaterialIcons } from '@expo/vector-icons';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { BusLeg } from '../api/types';
import { color, hairline, space, type } from '../design/tokens';
import { Countdown, etaLabel } from './Countdown';

const toMin = (hhmm: string) => parseInt(hhmm.slice(0, 2), 10) * 60 + parseInt(hhmm.slice(3, 5), 10);

type Props = { leg: BusLeg; tone: string; later: boolean; visible: boolean; onClose: () => void };

/** 시간표 하단 시트: 다음 열차 시각, 첫차·막차, 배차 간격. 지하철은 열차 시간표, 버스는 평균 배차 간격 기준이다. */
export function ScheduleSheet({ leg, tone, later, visible, onClose }: Props) {
  const insets = useSafeAreaInsets();
  const times = leg.next_times ?? [];
  const timetable = leg.schedule_kind === 'timetable';
  const first = leg.eta_sec ?? null;
  const vehicle = leg.mode === 'subway' ? '열차' : '버스';
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <View style={styles.root} accessibilityViewIsModal>
        <Pressable style={styles.backdrop} onPress={onClose} accessibilityRole="button" accessibilityLabel="시간표 닫기" />
        <View style={[styles.sheet, { paddingBottom: insets.bottom + space.md }]}>
          <View style={styles.grab} />
          <View style={[styles.accent, { backgroundColor: tone }]} />
          <Text style={styles.title}>{leg.board}</Text>
          <Text style={styles.sub}>{leg.route_name}{leg.direction ? ` · ${leg.direction} 방면` : ''}</Text>

          {leg.live ? (
            <View style={styles.block}>
              <Text style={styles.blockLabel}>실시간 도착 · 지금 기준</Text>
              {leg.live_sec1 == null ? (
                <Text style={styles.empty}>{leg.live_note || '도착 정보가 없어요'}</Text>
              ) : (
                <>
                  <View style={[styles.row, styles.rowFirst]} accessible accessibilityLabel={`첫 번째 버스 ${etaLabel(leg.live_sec1)}`}>
                    <Countdown sec={leg.live_sec1} style={styles.timeFirst} />
                    <Text style={styles.rel}>첫 번째 버스</Text>
                  </View>
                  {leg.live_sec2 ? (
                    <View style={styles.row} accessible accessibilityLabel={`다음 버스 ${etaLabel(leg.live_sec2)}`}>
                      <Countdown sec={leg.live_sec2} style={styles.time} />
                      <Text style={styles.rel}>다음 버스</Text>
                    </View>
                  ) : null}
                </>
              )}
            </View>
          ) : null}

          {timetable ? (
            <View style={styles.block}>
              <Text style={styles.blockLabel}>{later ? `환승 후 탈 수 있는 다음 ${vehicle}` : `다음 ${vehicle}`}</Text>
              {times.length === 0 ? (
                <Text style={styles.empty}>오늘 운행이 끝났어요</Text>
              ) : (
                times.map((t, i) => {
                  const rel = first !== null && !later ? first + ((toMin(t) - toMin(times[0]) + 1440) % 1440) * 60 : null;
                  return (
                    <View key={t} style={[styles.row, i === 0 && styles.rowFirst]} accessible accessibilityLabel={`${t}${rel !== null ? `, ${etaLabel(rel)}` : ''}`}>
                      <Text style={[styles.time, i === 0 && styles.timeFirst]}>{t}</Text>
                      {rel !== null ? <Countdown sec={rel} style={styles.rel} /> : null}
                    </View>
                  );
                })
              )}
            </View>
          ) : leg.live ? null : (
            <View style={styles.block}>
              <Text style={styles.blockLabel}>배차 간격</Text>
              <Text style={styles.big}>평균 {leg.interval_min ?? '-'}분</Text>
            </View>
          )}

          <View style={styles.facts}>
            <View style={styles.fact}>
              <Text style={styles.blockLabel}>첫차</Text>
              <Text style={styles.factValue}>{leg.first_time || '-'}</Text>
            </View>
            <View style={styles.fact}>
              <Text style={styles.blockLabel}>막차</Text>
              <Text style={styles.factValue}>{leg.last_time || '-'}</Text>
            </View>
            {timetable || leg.live ? (
              <View style={styles.fact}>
                <Text style={styles.blockLabel}>배차 간격</Text>
                <Text style={styles.factValue}>약 {leg.interval_min ?? '-'}분</Text>
              </View>
            ) : null}
          </View>

          <View style={styles.note}>
            <MaterialIcons name="info-outline" size={16} color={color.sub} accessible={false} />
            <Text style={styles.noteText}>
              {timetable ? '평일 시간표 기준이에요. 주말·공휴일, 지연에 따라 다를 수 있어요.' : leg.live ? '지금 버스 위치로 계산한 값이라 교통 상황에 따라 달라질 수 있어요.' : '평균 배차 간격 기준이에요. 실제 도착 시각과 다를 수 있어요.'}
            </Text>
          </View>

          <Pressable onPress={onClose} style={({ pressed }) => [styles.close, pressed && styles.pressed]} accessibilityRole="button" accessibilityLabel="닫기">
            <Text style={styles.closeText}>닫기</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(17,19,24,0.4)' },
  sheet: { backgroundColor: color.paper, borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingHorizontal: space.md, paddingTop: space.sm, maxHeight: '85%' },
  grab: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: color.line, marginBottom: space.md },
  accent: { height: 4, borderRadius: 2, marginBottom: space.md },
  title: { ...type.title, color: color.ink },
  sub: { ...type.body, color: color.sub, marginTop: space.xs },
  block: { marginTop: space.lg },
  blockLabel: { ...type.label, color: color.sub },
  empty: { ...type.body, color: color.ink, marginTop: space.sm },
  row: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', minHeight: 44, borderBottomWidth: hairline, borderBottomColor: color.line },
  rowFirst: { minHeight: 56 },
  time: { ...type.price, color: color.ink, fontVariant: ['tabular-nums'] },
  timeFirst: { fontSize: 32, lineHeight: 40 },
  rel: { ...type.body, color: color.sub },
  big: { ...type.price, color: color.ink, marginTop: space.xs },
  facts: { flexDirection: 'row', gap: space.lg, marginTop: space.lg },
  fact: { gap: space.xs },
  factValue: { ...type.price, color: color.ink, fontVariant: ['tabular-nums'] },
  note: { flexDirection: 'row', alignItems: 'flex-start', gap: space.xs, marginTop: space.lg },
  noteText: { ...type.small, color: color.sub, flex: 1 },
  close: { marginTop: space.lg, minHeight: 48, borderRadius: 24, backgroundColor: color.ink, alignItems: 'center', justifyContent: 'center' },
  closeText: { ...type.body, color: color.inkInverse },
  pressed: { opacity: 0.7 },
});
