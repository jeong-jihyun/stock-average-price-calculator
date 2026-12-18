// PositionCalculator · PnlCalculator · SimulationCalculator
// 모든 함수는 입력을 변경하지 않는 순수 함수다. 반올림은 표시 단계에서만 한다.
import type { Position, Trade, TradeResult, Unrealized } from './types';

/** 수량 비교 시 부동소수 오차 허용치 (소수점 주식 대응) */
export const QTY_EPSILON = 1e-9;

export function sortTrades(trades: readonly Trade[]): Trade[] {
  return [...trades].sort((a, b) =>
    a.date < b.date ? -1 : a.date > b.date ? 1 : a.sequence - b.sequence || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );
}

export class OversellError extends Error {
  constructor(public tradeId: string, public available: number, public requested: number) {
    super(`보유 수량(${available})보다 많이 매도할 수 없습니다.`);
  }
}

/** 이동평균법 포지션 계산 */
export function calculatePosition(trades: readonly Trade[]): Position {
  let Q = 0;
  let C = 0;
  let realized = 0;
  let totalBuy = 0;
  let totalSell = 0;
  const byTrade: TradeResult[] = [];

  for (const t of sortTrades(trades)) {
    if (t.side === 'BUY') {
      C += t.price * t.quantity + t.fee;
      Q += t.quantity;
      totalBuy += t.price * t.quantity;
      byTrade.push({ tradeId: t.id, quantityAfter: Q, costAfter: C, averageAfter: Q > QTY_EPSILON ? C / Q : null });
    } else {
      if (t.quantity > Q + QTY_EPSILON) throw new OversellError(t.id, Q, t.quantity);
      const A = Q > 0 ? C / Q : 0;
      const sellAll = Math.abs(t.quantity - Q) <= QTY_EPSILON;
      const allocated = sellAll ? C : A * t.quantity;
      const pnl = t.price * t.quantity - t.fee - allocated;
      realized += pnl;
      totalSell += t.price * t.quantity;
      Q = sellAll ? 0 : Q - t.quantity;
      C = sellAll ? 0 : C - allocated;
      byTrade.push({
        tradeId: t.id,
        realizedPnl: pnl,
        allocatedCost: allocated,
        quantityAfter: Q,
        costAfter: C,
        averageAfter: Q > QTY_EPSILON ? C / Q : null,
      });
    }
  }

  return {
    quantity: Q,
    remainingCost: C,
    averageCost: Q > QTY_EPSILON ? C / Q : null,
    realizedPnl: realized,
    totalBuyAmount: totalBuy,
    totalSellAmount: totalSell,
    realizedPnlByTrade: byTrade,
  };
}

/** 특정 시점 이전까지의 매도 가능 수량 (거래 입력 시 검증용) */
export function availableQuantity(trades: readonly Trade[], excludeTradeId?: string): number {
  return calculatePosition(trades.filter((t) => t.id !== excludeTradeId)).quantity;
}

/** 직접 입력한 현재가 기준 평가손익. 현재가 미입력은 0으로 대체하지 않는다. */
export function calculateUnrealized(position: Position, currentPrice: number | undefined | null): Unrealized {
  if (position.quantity <= QTY_EPSILON) return { status: 'NO_POSITION' };
  if (currentPrice == null || !(currentPrice > 0)) return { status: 'NO_PRICE' };
  const marketValue = currentPrice * position.quantity;
  const unrealizedPnl = marketValue - position.remainingCost;
  const returnRate = position.remainingCost > 0 ? (unrealizedPnl / position.remainingCost) * 100 : 0;
  return { status: 'OK', currentPrice, marketValue, unrealizedPnl, returnRate };
}

export interface BuySimulation {
  additionalCost: number;
  totalQuantity: number;
  totalCost: number;
  newAverageCost: number;
  averageChange: number | null; // 기존 평단 대비 변화 (보유 없으면 null)
}

/** 추가 매수 시뮬레이션 (실제 거래 저장과 분리) */
export function simulateBuy(
  position: Pick<Position, 'quantity' | 'remainingCost' | 'averageCost'>,
  price: number,
  quantity: number,
  fee: number,
): BuySimulation {
  const additionalCost = price * quantity + fee;
  const totalQuantity = position.quantity + quantity;
  const totalCost = position.remainingCost + additionalCost;
  const newAverageCost = totalCost / totalQuantity;
  return {
    additionalCost,
    totalQuantity,
    totalCost,
    newAverageCost,
    averageChange: position.averageCost == null ? null : newAverageCost - position.averageCost,
  };
}

export type TargetReason =
  | 'SAME_PRICE' // 예정가 = 목표 평단
  | 'ALREADY_REACHED' // 이미 목표 평단 이하/이상
  | 'OUT_OF_RANGE' // 목표가 현재 평단과 예정가 사이에 없음
  | 'NO_POSITION_BELOW_PRICE'; // 보유 없음 + 목표가 예정가 이하

export type TargetSolution =
  | { possible: false; reason: TargetReason; message: string }
  | {
      possible: true;
      exactQuantity: number; // 수수료 포함 정확한 해 (소수)
      integerQuantity: number; // 올림한 정수 수량
      totalAmount: number; // 정수 수량 기준 매수금액 + 수수료
      actualAverage: number; // 정수 수량 기준 실제 예상 평단
    };

/**
 * 목표 평단 역산.
 * (C + P·x + f) / (Q + x) = T  →  x = (C + f − T·Q) / (T − P)
 * 수수료 포함으로 계산한 뒤 정수 수량으로 올림하고 실제 예상 평단을 다시 계산한다.
 */
export function solveTargetAverage(
  position: Pick<Position, 'quantity' | 'remainingCost' | 'averageCost'>,
  targetAverage: number,
  buyPrice: number,
  fee: number,
): TargetSolution {
  const { quantity: Q, remainingCost: C, averageCost: A } = position;
  const T = targetAverage;
  const P = buyPrice;

  if (Math.abs(T - P) < 1e-12) {
    return { possible: false, reason: 'SAME_PRICE', message: '예정 매수가와 목표 평단이 같으면 유한한 수량으로 도달할 수 없습니다.' };
  }

  if (Q <= QTY_EPSILON || A == null) {
    // 보유 없음: 평단 = P + f/x → T > P 일 때만 가능
    if (T < P) {
      return { possible: false, reason: 'NO_POSITION_BELOW_PRICE', message: '보유 종목이 없을 때는 예정 매수가보다 낮은 평단을 만들 수 없습니다.' };
    }
  } else {
    if (Math.abs(T - A) < 1e-9) {
      return { possible: false, reason: 'ALREADY_REACHED', message: '현재 평단이 이미 목표 평단과 같습니다.' };
    }
    const lo = Math.min(A, P);
    const hi = Math.max(A, P);
    if (!(T > lo && T < hi)) {
      return {
        possible: false,
        reason: 'OUT_OF_RANGE',
        message: `목표 평단은 현재 평단과 예정 매수가 사이에 있어야 합니다.`,
      };
    }
  }

  const exact = (C + fee - T * Q) / (T - P);
  if (!(exact > 0) || !Number.isFinite(exact)) {
    return { possible: false, reason: 'ALREADY_REACHED', message: '수수료를 포함하면 양의 추가 수량으로 목표 평단에 접근할 수 없습니다.' };
  }
  const integerQuantity = Math.max(1, Math.ceil(exact - 1e-9));
  const totalAmount = P * integerQuantity + fee;
  const actualAverage = (C + totalAmount) / (Q + integerQuantity);
  return { possible: true, exactQuantity: exact, integerQuantity, totalAmount, actualAverage };
}
