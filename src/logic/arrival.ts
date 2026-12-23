import type { BusLeg } from '../api/types';

/** 남은 초를 말로. 1분 이내는 '곧 도착', 그 밖에는 'N분 NN초'. */
export function etaLabel(sec: number): string {
  if (sec <= 60) return '곧 도착';
  return `${Math.floor(sec / 60)}분 ${String(sec % 60).padStart(2, '0')}초`;
}

export const hhmmToMin = (t: string) => parseInt(t.slice(0, 2), 10) * 60 + parseInt(t.slice(3, 5), 10);

/** 앱이 30초마다 다시 받은 실시간 도착(해당 구간 객체에 묶어 둔다). */
export type Polled = { leg: BusLeg; sec1: number | null; sec2: number | null; note?: string };

/** 지하철 도착 문구 다듬기: '[3]번째 전역 (공덕)' → '3번째 전 역 · 공덕'. 다른 문구는 그대로. */
export function stationNote(note: string): string {
  return note.replace(/^\[(\d+)\]번째 전역 \((.+)\)$/, '$1번째 전 역 · $2');
}

/** 시간표 기준 다음 열차들의 남은 초. 시간표가 없거나 환승 후 구간이면 없다. */
export function timetableSecs(leg: BusLeg, later: boolean): number[] {
  if (later || leg.schedule_kind !== 'timetable' || leg.eta_sec == null) return [];
  const times = leg.next_times ?? [];
  // 자정을 넘기는 시각은 +24시간으로 센다
  return times.map((t) => leg.eta_sec! + ((hhmmToMin(t) - hhmmToMin(times[0]) + 1440) % 1440) * 60);
}

/** 받은 시점 기준 남은 초 목록. 실시간이 있으면 그 값(다시 받은 값 우선), 없으면 지하철은 다음 열차들의 시간표. 환승 후 구간은 없다. */
export function countdownSecs(leg: BusLeg, later: boolean, polled: Polled | null): number[] {
  if (later) return [];   // 환승해서 타는 차는 앞 구간을 마친 뒤의 일이라 지금 도착 정보로 세지 않는다
  if (leg.live) {
    const a = polled?.leg === leg ? polled : { sec1: leg.live_sec1 ?? null, sec2: leg.live_sec2 ?? null };
    return [a.sec1, a.sec2].filter((v): v is number => typeof v === 'number');
  }
  return timetableSecs(leg, later);
}

/** 카운트다운이 없을 때 쓰는 한 줄(운행 종료·시간표 시각·막차). 없으면 빈 문자열. */
export function fallbackText(leg: BusLeg, later = false, polled: Polled | null = null): string {
  if (leg.live && !later) return stationNote((polled?.leg === leg ? polled.note : leg.live_note) || '') || '도착 정보 없음';
  if (leg.schedule_kind === 'timetable') {
    const [next] = leg.next_times ?? [];
    if (!next) return '오늘 운행이 끝났어요';
    return `환승 후 다음 ${leg.mode === 'subway' ? '열차' : '버스'} ${next}`;
  }
  return leg.last_time ? `막차 ${leg.last_time}` : '';   // 배차 간격은 위 줄에 이미 나온다
}
