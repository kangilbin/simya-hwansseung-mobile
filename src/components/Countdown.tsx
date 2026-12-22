import { useEffect, useState } from 'react';
import { Text, type TextStyle } from 'react-native';
import { color, font } from '../design/tokens';

/** 남은 초를 말로. 1분 이내는 '곧 도착', 그 밖에는 'N분 NN초'. */
export function etaLabel(sec: number): string {
  if (sec <= 60) return '곧 도착';
  return `${Math.floor(sec / 60)}분 ${String(sec % 60).padStart(2, '0')}초`;
}

/** 받은 시점부터 1초마다 줄어드는 도착 카운트다운. `sec`가 바뀌면(key) 다시 시작한다. */
function Tick({ sec, style }: { sec: number; style?: TextStyle }) {
  const [start] = useState(() => Date.now());
  const [now, setNow] = useState(start);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const left = Math.max(0, sec - Math.floor((now - start) / 1000));
  return <Text style={[{ fontFamily: font.medium, fontVariant: ['tabular-nums'] }, style, { color: color.live }]}>{etaLabel(left)}</Text>;
}

export function Countdown({ sec, style }: { sec: number; style?: TextStyle }) {
  return <Tick key={sec} sec={sec} style={style} />;
}
