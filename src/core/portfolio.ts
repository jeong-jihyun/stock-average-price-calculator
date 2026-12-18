import { calculatePosition, calculateUnrealized } from './calc';
import type { AppData, Position, Stock, Unrealized } from './types';

export interface StockView {
  stock: Stock;
  position: Position;
  unrealized: Unrealized;
  tradeCount: number;
}

export interface PortfolioSummary {
  stockCount: number;
  holdingCount: number;
  totalCost: number;
  realizedPnl: number;
  /** 현재가가 입력된 보유 종목만 합산 */
  unrealizedPnl: number | null;
  unrealizedCost: number;
  missingPriceCount: number;
}

export function buildViews(data: AppData): StockView[] {
  return data.stocks.map((stock) => {
    const trades = data.trades.filter((t) => t.stockId === stock.id);
    const position = calculatePosition(trades);
    return { stock, position, unrealized: calculateUnrealized(position, stock.currentPrice), tradeCount: trades.length };
  });
}

export function summarize(views: StockView[]): PortfolioSummary {
  let totalCost = 0;
  let realized = 0;
  let unreal = 0;
  let unrealCost = 0;
  let priced = 0;
  let missing = 0;
  let holding = 0;
  for (const v of views) {
    totalCost += v.position.remainingCost;
    realized += v.position.realizedPnl;
    if (v.unrealized.status !== 'NO_POSITION') holding++;
    if (v.unrealized.status === 'OK') {
      unreal += v.unrealized.unrealizedPnl;
      unrealCost += v.position.remainingCost;
      priced++;
    } else if (v.unrealized.status === 'NO_PRICE') missing++;
  }
  return {
    stockCount: views.length,
    holdingCount: holding,
    totalCost,
    realizedPnl: realized,
    unrealizedPnl: priced > 0 ? unreal : null,
    unrealizedCost: unrealCost,
    missingPriceCount: missing,
  };
}
