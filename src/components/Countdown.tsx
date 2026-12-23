import { useEffect, useState } from 'react';
import { Text, type TextStyle } from 'react-native';
import { color, font } from '../design/tokens';
import { etaLabel } from '../logic/arrival';

/** 받은 시점의 남은 초 목록(`secs`)을 1초마다 줄인다. 지나간 차는 0 이하 값으로 남으니 쓰는 쪽에서 걸러 다음 차로 넘긴다.
 *  `secs`가 바뀌면(새로 받음) 이 훅을 쓰는 컴포넌트를 key로 다시 시작해야 한다. */
export function useRemaining(secs: number[], since?: number): number[] {
  const [mounted] = useState(() => Date.now());
  const start = since ?? mounted;   // since: 값을 받은 시각. 컴포넌트가 다시 시작해도 이어서 세야 할 때 준다
  const [now, setNow] = useState(mounted);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const elapsed = Math.max(0, Math.floor((now - start) / 1000));
  return secs.map((s) => s - elapsed);
}

/** 빨간 도착 시간 글자. */
export function Eta({ sec, style }: { sec: number; style?: TextStyle }) {
  return <Text style={[{ fontFamily: font.medium, fontVariant: ['tabular-nums'] }, style, { color: color.live }]}>{etaLabel(sec)}</Text>;
}
