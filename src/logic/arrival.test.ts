import type { BusLeg } from '../api/types';
import { countdownSecs, etaLabel, fallbackText, hhmmToMin, stationNote, timetableSecs } from './arrival';

const leg = (over: Partial<BusLeg> = {}): BusLeg =>
  ({ route_name: '2호선', mode: 'subway', board: '역', alight: '끝', stops: 3, minutes: 5, fare: 1550, walk_m: 100,
    board_lat: 0, board_lng: 0, alight_lat: 0, alight_lng: 0, path: [], stop_list: [], alt_routes: [], direction: '', alight_note: '', ...over }) as BusLeg;

describe('etaLabel', () => {
  it('1분 이내는 곧 도착', () => {
    expect(etaLabel(0)).toBe('곧 도착');
    expect(etaLabel(60)).toBe('곧 도착');
  });
  it('그 밖에는 분·초(초는 두 자리)', () => {
    expect(etaLabel(61)).toBe('1분 01초');
    expect(etaLabel(308)).toBe('5분 08초');
    expect(etaLabel(833)).toBe('13분 53초');
  });
});

describe('hhmmToMin', () => {
  it('시각을 분으로', () => expect(hhmmToMin('23:05')).toBe(23 * 60 + 5));
});

describe('countdownSecs', () => {
  it('지하철 시간표는 다음 열차들의 남은 초(첫 열차 기준 + 간격)', () => {
    const l = leg({ schedule_kind: 'timetable', eta_sec: 90, next_times: ['23:38', '23:51', '00:06'] });
    expect(countdownSecs(l, false, null)).toEqual([90, 90 + 13 * 60, 90 + 28 * 60]); // 00:06 은 자정을 넘겨 +24시간
  });
  it('환승 후 구간·시간표 없는 구간은 카운트다운이 없다', () => {
    expect(countdownSecs(leg({ schedule_kind: 'timetable', eta_sec: 90, next_times: ['23:38'] }), true, null)).toEqual([]);
    expect(countdownSecs(leg({ schedule_kind: 'interval' }), false, null)).toEqual([]);
  });
  it('환승 후 버스는 실시간 값이 있어도 카운트다운이 없다', () => {
    expect(countdownSecs(leg({ mode: 'bus', live: true, live_sec1: 308, live_sec2: 900 }), true, null)).toEqual([]);
  });
  it('버스 실시간은 받은 초(없는 값은 뺀다), 다시 받은 값이 있으면 그 값', () => {
    const l = leg({ mode: 'bus', live: true, live_sec1: 308, live_sec2: null });
    expect(countdownSecs(l, false, null)).toEqual([308]);
    expect(countdownSecs(l, false, { leg: l, sec1: 120, sec2: 900 })).toEqual([120, 900]);
    expect(countdownSecs(l, false, { leg: leg(), sec1: 1, sec2: 2 })).toEqual([308]); // 다른 구간의 값은 무시
  });
});

describe('fallbackText', () => {
  it('실시간인데 차가 없으면 안내 문구', () => expect(fallbackText(leg({ mode: 'bus', live: true, live_note: '운행종료' }))).toBe('운행종료'));
  it('환승 후 열차는 시각', () => expect(fallbackText(leg({ schedule_kind: 'timetable', next_times: ['23:38'] }))).toBe('환승 후 다음 열차 23:38'));
  it('환승 후 버스는 실시간이어도 막차 문구', () => expect(fallbackText(leg({ mode: 'bus', live: true, live_note: '', interval_min: 6, last_time: '00:50' }), true)).toBe('막차 00:50'));
  it('시간표가 끝났으면', () => expect(fallbackText(leg({ schedule_kind: 'timetable', next_times: [] }))).toBe('오늘 운행이 끝났어요'));
  it('시간표·실시간이 없으면 막차만(배차 간격은 위 줄에 나온다)', () => {
    expect(fallbackText(leg({ mode: 'bus', interval_min: 11, last_time: '00:58' }))).toBe('막차 00:58');
    expect(fallbackText(leg({ mode: 'bus', interval_min: 11 }))).toBe('');
  });
});

describe('지하철 실시간', () => {
  const l = leg({ live: true, live_sec1: null, live_note: '[3]번째 전역 (공덕)', schedule_kind: 'timetable', eta_sec: 90, next_times: ['23:38'] });
  it('남은 초가 없으면 문구를 다듬어 보여준다(다시 받은 문구 우선)', () => {
    expect(countdownSecs(l, false, null)).toEqual([]);
    expect(fallbackText(l)).toBe('3번째 전 역 · 공덕');
    expect(fallbackText(l, false, { leg: l, sec1: null, sec2: null, note: '전역 도착' })).toBe('전역 도착');
    expect(stationNote('서울 도착')).toBe('서울 도착');
  });
  it('실시간이어도 시간표 창은 시간표 남은 초를 쓴다', () => expect(timetableSecs(l, false)).toEqual([90]));
});
