import { memo, useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, LinearTransition } from 'react-native-reanimated';
import { formatMinutes, formatWon } from '../api/format';
import { tagLabel } from '../api/tags';
import type { RouteOption } from '../api/types';
import { color, font, hairline, space, type } from '../design/tokens';
import { PressableScale } from './PressableScale';

type Props = {
  option: RouteOption;
  best: boolean;
  onCallTaxi: (o: RouteOption) => void;
  onOpenMap: (o: RouteOption) => void;
};

function Step({ title, detail }: { title: string; detail: string }) {
  return (
    <View style={styles.step}>
      <View style={styles.dot} />
      <View style={styles.stepBody}>
        <Text style={styles.stepTitle}>{title}</Text>
        <Text style={styles.stepDetail}>{detail}</Text>
      </View>
    </View>
  );
}

/** 카드 대신 헤어라인으로만 나눈 한 줄. 탭하면 구간이 펼쳐진다. */
export const OptionRow = memo(function OptionRow({ option, best, onCallTaxi, onOpenMap }: Props) {
  const [open, setOpen] = useState(best);
  const toggle = useCallback(() => setOpen((v) => !v), []);
  const call = useCallback(() => onCallTaxi(option), [onCallTaxi, option]);
  const openMap = useCallback(() => onOpenMap(option), [onOpenMap, option]);
  const { bus, taxi } = option;

  const walk = taxi.walk === true;
  const title = bus ? (walk ? bus.route_name : `${bus.route_name} + 택시`) : '택시만 타기';
  const summary = bus
    ? walk
      ? `${bus.alight}에서 내려 걸어가요`
      : `${bus.alight}에서 내려 택시 ${formatWon(taxi.fare)}`
    : `${Math.round(taxi.distance_m / 100) / 10}km 직행`;

  return (
    <Animated.View layout={LinearTransition.duration(220)} style={styles.wrap}>
      <PressableScale onPress={toggle} pressedScale={0.99} haptic={false} accessibilityLabel={title}>
        <View style={styles.head}>
          <View style={styles.headText}>
            {option.tags.length > 0 ? <Text style={styles.tag}>{tagLabel(option.tags)}</Text> : null}
            <Text style={styles.title}>{title}</Text>
            <Text style={styles.summary} numberOfLines={1}>
              {summary}
            </Text>
            {option.saved > 0 ? (
              <Text style={styles.saving}>{formatWon(option.saved)} 아껴요</Text>
            ) : null}
          </View>
          <View style={styles.headRight}>
            <Text style={styles.price}>{formatWon(option.total_fare)}</Text>
            <Text style={styles.time}>{formatMinutes(option.total_minutes)}</Text>
          </View>
        </View>
      </PressableScale>

      {open ? (
        <Animated.View entering={FadeIn.duration(200)} style={styles.detail}>
          {bus ? (
            <>
              <Step
                title={`${bus.board}까지 도보 ${bus.walk_m}m`}
                detail={`${bus.route_name} 배차 평균 ${bus.wait_minutes}분 대기`}
              />
              <Step
                title={`${bus.route_name}${bus.direction ? ` ${bus.direction} 방면` : ''} ${bus.stops}정거장`}
                detail={`${bus.alight} 하차 · ${formatMinutes(bus.minutes)} · ${formatWon(bus.fare)}${bus.alight_note ? `\n${bus.alight_note}` : ''}`}
              />
            </>
          ) : null}
          <PressableScale onPress={openMap} pressedScale={0.97} accessibilityLabel="지도에서 경로 보기">
            <Text style={styles.mapLink}>지도에서 보기</Text>
          </PressableScale>
          {walk ? (
            <Step title={`${taxi.from_name}에서 도보 ${taxi.distance_m}m`} detail={`약 ${formatMinutes(taxi.minutes)}`} />
          ) : (
            <>
              <Step
                title={`${taxi.from_name}에서 택시`}
                detail={`${Math.round(taxi.distance_m / 100) / 10}km · 약 ${formatMinutes(taxi.minutes)} · ${formatWon(taxi.fare)}`}
              />
              <PressableScale onPress={call} style={styles.cta} accessibilityLabel="카카오 T 호출">
                <Text style={styles.ctaText}>카카오 T로 택시 부르기</Text>
              </PressableScale>
            </>
          )}
        </Animated.View>
      ) : null}
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  mapLink: { ...type.small, fontFamily: font.medium, color: color.ink, textDecorationLine: 'underline', minHeight: 44, textAlignVertical: 'center', paddingTop: space.sm },
  wrap: { borderBottomWidth: hairline, borderBottomColor: color.line },
  head: { flexDirection: 'row', alignItems: 'center', paddingVertical: space.lg, minHeight: 72 },
  headText: { flex: 1, paddingRight: space.md },
  headRight: { alignItems: 'flex-end' },
  tag: { ...type.small, fontFamily: font.bold, color: color.ink, marginBottom: 2 },
  title: { ...type.body, color: color.ink },
  summary: { ...type.small, color: color.sub, marginTop: 2 },
  saving: { ...type.small, fontFamily: font.medium, color: color.saving, marginTop: 4 },
  price: { ...type.price, color: color.ink },
  time: { ...type.small, color: color.mute, marginTop: 2 },
  detail: { paddingBottom: space.lg },
  step: { flexDirection: 'row', paddingVertical: space.sm },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: color.ink,
    marginTop: 8,
    marginRight: space.md,
  },
  stepBody: { flex: 1 },
  stepTitle: { ...type.body, color: color.ink },
  stepDetail: { ...type.small, color: color.sub },
  cta: {
    marginTop: space.md,
    height: 52,
    borderRadius: 26,
    borderWidth: hairline,
    borderColor: color.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaText: { ...type.body, color: color.ink },
});
