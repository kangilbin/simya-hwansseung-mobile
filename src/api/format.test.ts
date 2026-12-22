import { formatMinutes, formatWon, walkTime } from './format';

it('금액·분 표기', () => {
  expect(formatWon(1550)).toBe('1,550원');
  expect(formatMinutes(59)).toBe('59분');
  expect(formatMinutes(92)).toBe('1시간 32분');
});

it('걷는 시간은 분당 70m, 최소 1분', () => {
  expect(walkTime(701)).toBe('약 10분');
  expect(walkTime(248)).toBe('약 4분');
  expect(walkTime(10)).toBe('약 1분');
});
