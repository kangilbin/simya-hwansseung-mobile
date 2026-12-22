import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { color, font, hairline, type } from '../design/tokens';

export type Tab = 'search' | 'map';
export const TAB_HEIGHT = 56;

const TABS: { key: Tab; label: string }[] = [
  { key: 'search', label: '검색' },
  { key: 'map', label: '지도' },
];

/** 하단 탭. 선택은 색이 아니라 위쪽 굵은 선과 글자 굵기로 표시한다. */
export const TabBar = memo(function TabBar({ tab, onChange }: { tab: Tab; onChange: (t: Tab) => void }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.bar, { height: TAB_HEIGHT + insets.bottom, paddingBottom: insets.bottom }]} accessibilityRole="tablist">
      {TABS.map((t) => {
        const on = t.key === tab;
        return (
          <Pressable
            key={t.key}
            style={({ pressed }) => [styles.tab, on && styles.tabOn, pressed && styles.pressed]}
            onPress={() => onChange(t.key)}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={t.label}
          >
            <Text style={[styles.label, on && styles.labelOn]}>{t.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
});

const styles = StyleSheet.create({
  bar: { position: 'absolute', left: 0, right: 0, bottom: 0, zIndex: 30, elevation: 30, flexDirection: 'row', backgroundColor: color.paper, borderTopWidth: hairline, borderTopColor: color.line },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', borderTopWidth: 3, borderTopColor: 'transparent', marginTop: -1 },
  tabOn: { borderTopColor: color.ink },
  pressed: { opacity: 0.6 },
  label: { ...type.body, fontFamily: font.medium, color: color.mute },
  labelOn: { fontFamily: font.bold, color: color.ink },
});
