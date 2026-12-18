import { memo } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { color, hairline, space, type } from '../design/tokens';

type Props = {
  label: string;
  value: string;
  placeholder: string;
  focused: boolean;
  onChangeText: (t: string) => void;
  onFocus: () => void;
};

/** 박스 없이 밑줄 하나로 구분하는 입력줄 */
export const PlaceField = memo(function PlaceField({
  label,
  value,
  placeholder,
  focused,
  onChangeText,
  onFocus,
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
  input: { ...type.body, flex: 1, color: color.ink, paddingVertical: space.md },
});
