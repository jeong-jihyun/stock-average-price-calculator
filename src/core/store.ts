// StockStore · TradeStore — localStorage 저장, 스키마·참조 무결성 검사
// 모든 변경 함수는 새 AppData를 반환하는 순수 함수다.
import { calculatePosition, OversellError } from './calc';
import type { AppData, Stock, Trade } from './types';

export const STORAGE_KEY = 'stock-average-price-calculator:v1';

export function newId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
}

export function emptyData(): AppData {
  return { schemaVersion: 1, stocks: [], trades: [], updatedAt: new Date().toISOString() };
}

export function todayLocal(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** 스키마·참조 무결성 검사. 문제 목록을 반환 (빈 배열 = 정상). JSON 복원에도 사용. */
export function validateData(raw: unknown): string[] {
  const errors: string[] = [];
  if (!raw || typeof raw !== 'object') return ['데이터 형식이 올바르지 않습니다.'];
  const d = raw as Partial<AppData>;
  if (d.schemaVersion !== 1) errors.push('지원하지 않는 데이터 버전입니다.');
  if (!Array.isArray(d.stocks) || !Array.isArray(d.trades)) return [...errors, '종목 또는 거래 목록이 없습니다.'];

  const stockIds = new Set<string>();
  d.stocks.forEach((s, i) => {
    if (!s || typeof s.id !== 'string' || !s.id) errors.push(`${i + 1}번째 종목의 ID가 없습니다.`);
    else if (stockIds.has(s.id)) errors.push(`중복된 종목 ID가 있습니다.`);
    else stockIds.add(s.id);
    if (!s || typeof s.name !== 'string' || !s.name.trim()) errors.push(`${i + 1}번째 종목의 이름이 없습니다.`);
    if (s?.currentPrice != null && !(isNum(s.currentPrice) && s.currentPrice > 0)) errors.push(`${s.name ?? i + 1} 현재가가 올바르지 않습니다.`);
  });

  const tradeIds = new Set<string>();
  const externalIds = new Set<string>();
  d.trades.forEach((t, i) => {
    const n = `${i + 1}번째 거래`;
    if (!t || typeof t.id !== 'string' || !t.id) return errors.push(`${n}의 ID가 없습니다.`);
    if (tradeIds.has(t.id)) errors.push(`중복된 거래 ID가 있습니다.`);
    tradeIds.add(t.id);
    if (!stockIds.has(t.stockId)) errors.push(`${n}가 없는 종목을 가리킵니다.`);
    if (typeof t.date !== 'string' || !DATE_RE.test(t.date)) errors.push(`${n}의 날짜가 올바르지 않습니다.`);
    if (t.side !== 'BUY' && t.side !== 'SELL') errors.push(`${n}의 매수/매도 구분이 올바르지 않습니다.`);
    if (!(isNum(t.price) && t.price > 0)) errors.push(`${n}의 가격이 올바르지 않습니다.`);
    if (!(isNum(t.quantity) && t.quantity > 0)) errors.push(`${n}의 수량이 올바르지 않습니다.`);
    if (!(isNum(t.fee) && t.fee >= 0)) errors.push(`${n}의 수수료가 올바르지 않습니다.`);
    if (!isNum(t.sequence)) errors.push(`${n}의 순서 값이 없습니다.`);
    if (t.externalId != null) {
      if (externalIds.has(t.externalId)) errors.push(`같은 연동 체결이 두 번 등록되어 있습니다.`);
      externalIds.add(t.externalId);
    }
  });

  if (errors.length === 0) {
    for (const s of d.stocks) {
      try {
        calculatePosition(d.trades.filter((t) => t.stockId === s.id));
      } catch (e) {
        if (e instanceof OversellError) errors.push(`${s.name}: 보유 수량보다 많이 매도한 거래가 있습니다.`);
        else throw e;
      }
    }
  }
  return errors;
}

export type LoadResult = { data: AppData; error?: string };

export function loadData(storage: Storage = localStorage): LoadResult {
  let text: string | null;
  try {
    text = storage.getItem(STORAGE_KEY);
  } catch {
    return { data: emptyData(), error: '이 브라우저에서 저장소를 사용할 수 없습니다. 개인정보 보호 모드인지 확인해 주세요.' };
  }
  if (!text) return { data: emptyData() };
  try {
    const parsed = JSON.parse(text);
    const errors = validateData(parsed);
    if (errors.length) return { data: emptyData(), error: '저장된 데이터에 문제가 있어 불러오지 못했습니다: ' + errors[0] };
    return { data: parsed as AppData };
  } catch {
    return { data: emptyData(), error: '저장된 데이터를 읽을 수 없습니다.' };
  }
}

/** 저장 전 무결성 검사. 실패 시 Error를 던진다 (용량 초과 포함). */
export function saveData(data: AppData, storage: Storage = localStorage): void {
  const errors = validateData(data);
  if (errors.length) throw new Error(errors[0]);
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    throw new Error('저장 공간이 부족하거나 저장할 수 없습니다. 백업 후 불필요한 데이터를 정리해 주세요.');
  }
}

const touch = (d: AppData): AppData => ({ ...d, updatedAt: new Date().toISOString() });

// ── StockStore ──
export type StockInput = Pick<Stock, 'name' | 'code' | 'memo'>;

export function addStock(d: AppData, input: StockInput): { data: AppData; stock: Stock } {
  const stock: Stock = { id: newId(), ...clean(input) };
  return { data: touch({ ...d, stocks: [...d.stocks, stock] }), stock };
}

/** 보유 현황(수량·평단)으로 종목을 시작한다: 평단을 가격으로 한 기초 매수 1건 */
export function addStockWithHolding(d: AppData, input: StockInput, holding?: { quantity: number; average: number; date?: string }): { data: AppData; stock: Stock } {
  const r = addStock(d, input);
  if (!holding || !(holding.quantity > 0) || !(holding.average > 0)) return r;
  const data = upsertTrade(r.data, {
    stockId: r.stock.id,
    date: holding.date ?? todayLocal(),
    side: 'BUY',
    price: holding.average,
    quantity: holding.quantity,
    fee: 0,
    source: 'OPENING',
  });
  return { data, stock: r.stock };
}

export function updateStock(d: AppData, id: string, patch: Partial<Omit<Stock, 'id'>>): AppData {
  return touch({ ...d, stocks: d.stocks.map((s) => (s.id === id ? { ...s, ...clean(patch) } : s)) });
}

export function setCurrentPrice(d: AppData, id: string, price: number | undefined): AppData {
  return touch({
    ...d,
    stocks: d.stocks.map((s) =>
      s.id === id
        ? price == null
          ? { ...s, currentPrice: undefined, currentPriceUpdatedAt: undefined, priceSource: undefined, priceBaseDate: undefined }
          : { ...s, currentPrice: price, currentPriceUpdatedAt: new Date().toISOString(), priceSource: 'MANUAL' as const, priceBaseDate: undefined }
        : s,
    ),
  });
}

/** 자동 시세(전일 종가) 일괄 반영. 종목코드로 매칭한다. */
export function applyQuotes(d: AppData, quotes: { code: string; close: number; baseDate: string }[]): AppData {
  const byCode = new Map(quotes.map((q) => [q.code, q]));
  const now = new Date().toISOString();
  return touch({
    ...d,
    stocks: d.stocks.map((s) => {
      const q = s.code ? byCode.get(s.code) : undefined;
      return q && q.close > 0 ? { ...s, currentPrice: q.close, currentPriceUpdatedAt: now, priceSource: 'AUTO' as const, priceBaseDate: q.baseDate } : s;
    }),
  });
}

export function deleteStock(d: AppData, id: string): AppData {
  return touch({ ...d, stocks: d.stocks.filter((s) => s.id !== id), trades: d.trades.filter((t) => t.stockId !== id) });
}

function clean<T extends Partial<StockInput>>(o: T): T {
  const out = { ...o };
  if (out.name != null) out.name = out.name.trim();
  if (out.code != null) out.code = out.code.trim() || undefined;
  if (out.memo != null) out.memo = out.memo.trim() || undefined;
  return out;
}

// ── TradeStore ──
export type TradeInput = Omit<Trade, 'id' | 'sequence'>;

export function nextSequence(trades: readonly Trade[], stockId: string, date: string): number {
  return trades.filter((t) => t.stockId === stockId && t.date === date).reduce((m, t) => Math.max(m, t.sequence + 1), 0);
}

/** 거래 추가/수정. 변경 후 초과 매도가 생기면 OversellError. */
export function upsertTrade(d: AppData, input: TradeInput, id?: string): AppData {
  if (!d.stocks.some((s) => s.id === input.stockId)) throw new Error('없는 종목입니다.');
  const existing = id ? d.trades.find((t) => t.id === id) : undefined;
  const sequence =
    existing && existing.date === input.date ? existing.sequence : nextSequence(d.trades.filter((t) => t.id !== id), input.stockId, input.date);
  const trade: Trade = { ...input, id: existing?.id ?? newId(), sequence };
  const trades = existing ? d.trades.map((t) => (t.id === id ? trade : t)) : [...d.trades, trade];
  calculatePosition(trades.filter((t) => t.stockId === input.stockId)); // 초과 매도 검사
  return touch({ ...d, trades });
}

/** 거래 삭제. 삭제로 이후 매도가 초과 매도가 되면 OversellError. */
export function deleteTrade(d: AppData, id: string): AppData {
  const target = d.trades.find((t) => t.id === id);
  if (!target) return d;
  const trades = d.trades.filter((t) => t.id !== id);
  calculatePosition(trades.filter((t) => t.stockId === target.stockId));
  return touch({ ...d, trades });
}
