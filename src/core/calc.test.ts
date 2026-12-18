import { calculatePosition, calculateUnrealized, OversellError, simulateBuy, solveTargetAverage } from './calc';
import type { Trade } from './types';

const t = (p: Partial<Trade> & Pick<Trade, 'side' | 'price' | 'quantity'>): Trade => ({
  id: Math.random().toString(36).slice(2),
  stockId: 's1',
  date: '2026-01-01',
  sequence: 0,
  fee: 0,
  ...p,
});

describe('기능 정의서 v1.1 수용 테스트', () => {
  const trades = [
    t({ id: 'b1', side: 'BUY', price: 10000, quantity: 10, fee: 100, date: '2026-01-02' }),
    t({ id: 's1', side: 'SELL', price: 9000, quantity: 5, fee: 50, date: '2026-01-03' }),
  ];

  it('매수 수수료 포함 원가·평단', () => {
    const p = calculatePosition([trades[0]]);
    expect(p.remainingCost).toBe(100100);
    expect(p.averageCost).toBe(10010);
  });

  it('매도 배분원가·실현손익·잔여 평단 유지', () => {
    const p = calculatePosition(trades);
    const sell = p.realizedPnlByTrade.find((r) => r.tradeId === 's1')!;
    expect(sell.allocatedCost).toBe(50050);
    expect(sell.realizedPnl).toBe(-5100);
    expect(p.quantity).toBe(5);
    expect(p.remainingCost).toBe(50050);
    expect(p.averageCost).toBe(10010);
  });

  it('현재가 11,000원 평가손익', () => {
    const u = calculateUnrealized(calculatePosition(trades), 11000);
    expect(u.status).toBe('OK');
    if (u.status !== 'OK') return;
    expect(u.marketValue).toBe(55000);
    expect(u.unrealizedPnl).toBe(4950);
    expect(u.returnRate).toBeCloseTo(9.89, 2);
  });

  it('현재가 미입력 시 0으로 대체하지 않음', () => {
    expect(calculateUnrealized(calculatePosition(trades), undefined).status).toBe('NO_PRICE');
  });
});

describe('정렬·검증', () => {
  it('입력 순서와 무관하게 날짜·sequence 순으로 계산', () => {
    const a = t({ id: 'a', side: 'BUY', price: 100, quantity: 10, date: '2026-01-01', sequence: 0 });
    const b = t({ id: 'b', side: 'SELL', price: 200, quantity: 10, date: '2026-01-01', sequence: 1 });
    expect(calculatePosition([b, a]).realizedPnl).toBe(1000);
  });

  it('초과 매도 차단', () => {
    expect(() =>
      calculatePosition([t({ side: 'BUY', price: 100, quantity: 1 }), t({ side: 'SELL', price: 100, quantity: 2, sequence: 1 })]),
    ).toThrow(OversellError);
  });

  it('소수점 수량 전량 매도 시 잔여 0', () => {
    const p = calculatePosition([
      t({ side: 'BUY', price: 100, quantity: 0.1 }),
      t({ side: 'BUY', price: 100, quantity: 0.2, sequence: 1 }),
      t({ side: 'SELL', price: 110, quantity: 0.3, sequence: 2 }),
    ]);
    expect(p.quantity).toBe(0);
    expect(p.remainingCost).toBe(0);
    expect(p.averageCost).toBeNull();
    expect(p.realizedPnl).toBeCloseTo(3, 9);
  });
});

describe('시뮬레이션', () => {
  const pos = { quantity: 30, remainingCost: 270000, averageCost: 9000 };

  it('추가 매수 예상 평단 (프로토타입 예시)', () => {
    const s = simulateBuy(pos, 7000, 20, 0);
    expect(s.newAverageCost).toBe(8200);
    expect(s.additionalCost).toBe(140000);
    expect(s.averageChange).toBe(-800);
  });

  it('목표 평단 역산 정수 수량 + 실제 평단', () => {
    const r = solveTargetAverage(pos, 8000, 7000, 0);
    expect(r.possible).toBe(true);
    if (!r.possible) return;
    expect(r.integerQuantity).toBe(30);
    expect(r.actualAverage).toBe(8000);
  });

  it('수수료 포함 시 올림 후 실제 평단은 목표 이하', () => {
    const r = solveTargetAverage(pos, 8000, 7000, 1000);
    if (!r.possible) throw new Error('should be possible');
    expect(r.integerQuantity).toBe(31);
    expect(r.actualAverage).toBeLessThanOrEqual(8000);
  });

  it('불가능한 조건 사유', () => {
    expect(solveTargetAverage(pos, 7000, 7000, 0)).toMatchObject({ possible: false, reason: 'SAME_PRICE' });
    expect(solveTargetAverage(pos, 6500, 7000, 0)).toMatchObject({ possible: false, reason: 'OUT_OF_RANGE' });
    expect(solveTargetAverage(pos, 9500, 7000, 0)).toMatchObject({ possible: false, reason: 'OUT_OF_RANGE' });
  });

  it('평단 올리기(물타기 반대)도 범위 안이면 가능', () => {
    const r = solveTargetAverage(pos, 10000, 12000, 0);
    expect(r).toMatchObject({ possible: true, integerQuantity: 15, actualAverage: 10000 });
  });
});
