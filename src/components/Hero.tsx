import { MaterialIcons } from '@expo/vector-icons';
import { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { color, font, route, space, type } from '../design/tokens';

const DOT = 12;
const VEHICLE = 22;   // 버스·택시 아이콘 크기: 각 구간(파랑 실선·주황 점선) 바로 위 가운데에 얹는다

/** 홈 상단 큰 문구. 윗줄은 작게, 아랫줄(앱이 무엇인지)은 한 줄로 크게(화면 폭에 맞춰 줄어듦), 그 아래 글 폭만큼 이어지는 '버스 → 택시' 모티프 선으로 동작을 보여준다. */
export const Hero = memo(function Hero() {
  return (
    <View style={styles.wrap} accessible accessibilityRole="header" accessibilityLabel="택시비 폭탄 막아주는 심야 최적 환승 경로">
      <Text style={styles.lead} accessible={false}>
        택시비 <Text style={styles.leadStrong}>폭탄</Text> 막아주는
      </Text>
      <Text style={styles.main} accessible={false} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
        심야 최적 환승 경로
      </Text>
      {/* 장식: 출발 → 대중교통(파랑 실선) → 마지막만 택시(주황 점선) → 도착. 지도 결과 화면의 선과 같은 색·모양 */}
      <View style={styles.motif} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        <View style={styles.start} />
        <View style={styles.transit}>
          <MaterialIcons name="directions-bus" size={VEHICLE} color={route.bus} style={styles.vehicleIcon} />
        </View>
        <View style={styles.taxi}>
          <MaterialIcons name="local-taxi" size={VEHICLE} color={route.taxi} style={styles.vehicleIcon} />
          {Array.from({ length: 4 }, (_, i) => (
            <View key={i} style={styles.dash} />
          ))}
        </View>
        <View style={styles.end} />
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: { marginTop: space.xl, marginBottom: space.xl },
  lead: { fontFamily: font.medium, fontSize: 20, lineHeight: 28, letterSpacing: -0.4, color: color.sub },
  leadStrong: { fontFamily: font.bold, color: color.ink },
  main: { ...type.hero, color: color.ink, marginTop: space.xs },
  motif: { flexDirection: 'row', alignItems: 'center', marginTop: space.md + VEHICLE },
  start: { width: DOT, height: DOT, borderRadius: DOT / 2, borderWidth: 2, borderColor: color.ink, backgroundColor: color.paper },
  transit: { flex: 1, height: 6, borderRadius: 3, backgroundColor: route.bus, marginHorizontal: 4 },
  taxi: { flexDirection: 'row', alignItems: 'center', gap: 5, marginRight: 4 },
  vehicleIcon: { position: 'absolute', bottom: 8, left: '50%', marginLeft: -VEHICLE / 2 },
  dash: { width: 9, height: 5, borderRadius: 2, backgroundColor: route.taxi },
  end: { width: DOT, height: DOT, borderRadius: DOT / 2, borderWidth: 2, borderColor: route.taxi, backgroundColor: color.paper },
});
