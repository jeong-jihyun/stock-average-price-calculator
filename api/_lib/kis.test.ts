import { planSegments } from './kis.js';

describe('한투 조회 구간 나누기', () => {
  it('3개월 이내만', () => {
    expect(planSegments('20261101', '20261218', '20261218')).toEqual([{ inner: true, start: '20261101', end: '20261218' }]);
  });
  it('1년 범위는 이전 3개월 단위 + 이내', () => {
    const s = planSegments('20251218', '20261218', '20261218');
    expect(s[s.length - 1]).toEqual({ inner: true, start: '20260918', end: '20261218' });
    expect(s.filter((x) => !x.inner).map((x) => [x.start, x.end])).toEqual([
      ['20251218', '20260317'],
      ['20260318', '20260617'],
      ['20260618', '20260917'],
    ]);
  });
  it('과거 구간만', () => {
    expect(planSegments('20250101', '20250131', '20261218')).toEqual([{ inner: false, start: '20250101', end: '20250131' }]);
  });
});
