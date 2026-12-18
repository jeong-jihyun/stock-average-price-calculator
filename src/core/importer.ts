// 연동 체결내역 → 종목·거래 등록 계획. 실제 저장 전 미리보기와 검증에 쓴다.
import { calculatePosition, OversellError } from './calc';
import { newId } from './store';
import type { AppData, Stock, Trade } from './types';

export interface Fill {
  externalId: string;
  date: string;
  time: string;
  side: 'BUY' | 'SELL';
  code: string;
  name: string;
  quantity: number;
  price: number;
  amount: number;
}

export interface FeeRates {
  /** 매수 수수료율 (%) */
  buy: number;
  /** 매도 수수료율 (%) */
  sell: number;
  /** 매도 세금율 (%) — 직접 입력, 자동 계산하지 않음 */
  sellTax: number;
}

export interface StockPlan {
  code: string;
  name: string;
  stockId: string;
  isNew: boolean;
  trades: Trade[];
  duplicates: number;
  error?: string;
}

export interface ImportPlan {
  stocks: StockPlan[];
  newStocks: Stock[];
  totalFills: number;
  importable: number;
  duplicates: number;
  blocked: number;
}

export function estimateFee(f: Pick<Fill, 'side' | 'amount'>, r: FeeRates): number {
  const rate = f.side === 'BUY' ? r.buy : r.sell + r.sellTax;
  return Math.round((f.amount * rate) / 100);
}

export function planImport(data: AppData, fills: Fill[], rates: FeeRates): ImportPlan {
  const existingIds = new Set(data.trades.map((t) => t.externalId).filter(Boolean) as string[]);
  const byCode = new Map<string, Fill[]>();
  for (const f of fills) byCode.set(f.code, [...(byCode.get(f.code) ?? []), f]);

  const stocks: StockPlan[] = [];
  const newStocks: Stock[] = [];

  for (const [code, list] of byCode) {
    const sorted = [...list].sort((a, b) => (a.date + a.time < b.date + b.time ? -1 : 1));
    const found = data.stocks.find((s) => s.code === code);
    const stockId = found?.id ?? newId();
    if (!found) newStocks.push({ id: stockId, name: sorted[0].name || code, code });

    const existingTrades = data.trades.filter((t) => t.stockId === stockId);
    const seqByDate = new Map<string, number>();
    const nextSeq = (date: string) => {
      const base = seqByDate.get(date) ?? existingTrades.filter((t) => t.date === date).reduce((m, t) => Math.max(m, t.sequence + 1), 0);
      seqByDate.set(date, base + 1);
      return base;
    };

    let duplicates = 0;
    const trades: Trade[] = [];
    for (const f of sorted) {
      if (existingIds.has(f.externalId)) {
        duplicates++;
        continue;
      }
      trades.push({
        id: newId(),
        stockId,
        date: f.date,
        sequence: nextSeq(f.date),
        side: f.side,
        price: f.price,
        quantity: f.quantity,
        fee: estimateFee(f, rates),
        source: 'KIS',
        externalId: f.externalId,
      });
    }

    let error: string | undefined;
    try {
      calculatePosition([...existingTrades, ...trades]);
    } catch (e) {
      if (!(e instanceof OversellError)) throw e;
      error = '조회 기간 이전에 산 주식을 파는 기록이 있어 보유 수량이 맞지 않아요. 시작일을 처음 매수한 날 이전으로 넓혀 주세요.';
    }
    stocks.push({ code, name: found?.name ?? sorted[0].name ?? code, stockId, isNew: !found, trades, duplicates, error });
  }

  stocks.sort((a, b) => a.name.localeCompare(b.name, 'ko'));
  const ok = stocks.filter((s) => !s.error);
  return {
    stocks,
    newStocks: newStocks.filter((ns) => ok.some((s) => s.stockId === ns.id && s.trades.length > 0)),
    totalFills: fills.length,
    importable: ok.reduce((n, s) => n + s.trades.length, 0),
    duplicates: stocks.reduce((n, s) => n + s.duplicates, 0),
    blocked: stocks.filter((s) => s.error).reduce((n, s) => n + s.trades.length, 0),
  };
}

/** 검증을 통과한 종목의 거래만 반영한다 */
export function applyImport(data: AppData, plan: ImportPlan): AppData {
  const trades = plan.stocks.filter((s) => !s.error).flatMap((s) => s.trades);
  return { ...data, stocks: [...data.stocks, ...plan.newStocks], trades: [...data.trades, ...trades], updatedAt: new Date().toISOString() };
}
