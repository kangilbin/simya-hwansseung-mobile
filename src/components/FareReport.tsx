import { memo, useCallback, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { color, hairline, space, type } from '../design/tokens';
import { PressableScale } from './PressableScale';

type Props = { onReport: (actual: number) => Promise<void> };
type Status = 'idle' | 'input' | 'sending' | 'done' | 'error';

/** 실제로 낸 택시 요금을 알려주면 요금 추정 보정에 쓴다(익명). */
export const FareReport = memo(function FareReport({ onReport }: Props) {
  const [status, setStatus] = useState<Status>('idle');
  const [text, setText] = useState('');
  const [msg, setMsg] = useState('');

  const open = useCallback(() => setStatus('input'), []);
  const send = useCallback(async () => {
    const n = Number(text.replace(/[^0-9]/g, ''));
    if (n < 3000 || n > 300000) {
      setMsg('3,000원~300,000원 사이로 입력해 주세요');
      setStatus('error');
      return;
    }
    setStatus('sending');
    try {
      await onReport(n);
      setStatus('done');
    } catch (e) {
      setMsg(e instanceof Error ? e.message : '보내지 못했어요');
      setStatus('error');
    }
  }, [onReport, text]);

  if (status === 'done') {
    return <Text style={styles.note}>고마워요. 요금 추정을 고치는 데 쓸게요.</Text>;
  }
  if (status === 'idle') {
    return (
      <PressableScale onPress={open} pressedScale={0.97} haptic={false} accessibilityLabel="실제 택시 요금 알려주기">
        <Text style={styles.link}>택시를 탔다면 실제 요금 알려주기</Text>
      </PressableScale>
    );
  }
  return (
    <View>
      <View style={styles.row}>
        <TextInput
          style={styles.input}
          value={text}
          onChangeText={setText}
          placeholder="예: 18500"
          placeholderTextColor={color.mute}
          keyboardType="number-pad"
          maxLength={7}
          selectionColor={color.ink}
          accessibilityLabel="실제 택시 요금"
        />
        <PressableScale onPress={send} pressedScale={0.95} accessibilityLabel="요금 보내기">
          <Text style={styles.send}>{status === 'sending' ? '보내는 중' : '보내기'}</Text>
        </PressableScale>
      </View>
      {status === 'error' ? <Text style={styles.error}>{msg}</Text> : null}
    </View>
  );
});

const styles = StyleSheet.create({
  link: { ...type.small, color: color.sub, paddingVertical: space.md, textDecorationLine: 'underline' },
  row: { flexDirection: 'row', alignItems: 'center', borderBottomWidth: hairline, borderBottomColor: color.ink },
  input: { ...type.body, flex: 1, color: color.ink, paddingVertical: space.sm },
  send: { ...type.body, color: color.ink, paddingHorizontal: space.sm, paddingVertical: space.sm },
  note: { ...type.small, color: color.sub, paddingVertical: space.md },
  error: { ...type.small, color: color.sub, marginTop: space.xs },
});
