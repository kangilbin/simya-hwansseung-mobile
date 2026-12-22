import { memo } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { color, hairline, type } from '../design/tokens';
import { LocateButton } from './LocateButton';

type Props = {
  label: string;
  value: string;
  placeholder: string;
  focused: boolean;
  onChangeText: (t: string) => void;
  onFocus: () => void;
  /** 있으면 입력줄 끝에 현위치 버튼을 둔다 */
  onLocate?: () => void;
  locating?: boolean;
};

/** 박스 없이 밑줄 하나로 구분하는 입력줄 */
export const PlaceField = memo(function PlaceField({
  label,
  value,
  placeholder,
  focused,
  onChangeText,
  onFocus,
  onLocate,
  locating = false,
}: Props) {
  return (
    <View style={[styles.row, focused ? styles.rowFocused : null]}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        style={styles.input}
        value={value}
        placeholder={placeholder}
        placeholderTextColor={color.mute}
        onChangeText={onChangeText}
        onFocus={onFocus}
        selectionColor={color.ink}
        autoCorrect={false}
        returnKeyType="search"
        accessibilityLabel={label}
      />
      {onLocate ? <LocateButton onPress={onLocate} loading={locating} label="현재 위치를 출발지로" /> : null}
    </View>
  );
});

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 56,
    borderBottomWidth: hairline,
    borderBottomColor: color.line,
  },
  rowFocused: { borderBottomColor: color.ink },
  label: { ...type.label, color: color.mute, width: 44 },
  // placeholder 는 줄 높이를 따로 그려서 윗부분이 잘릴 수 있어, 줄 높이 대신 고정 높이로 가운데 맞춘다
  input: { fontFamily: type.body.fontFamily, fontSize: type.body.fontSize, flex: 1, height: 56, color: color.ink, paddingVertical: 0, textAlignVertical: 'center' },
});
