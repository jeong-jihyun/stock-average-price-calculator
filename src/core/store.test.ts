import { OversellError } from './calc';
import { addStock, deleteStock, deleteTrade, emptyData, loadData, saveData, STORAGE_KEY, upsertTrade, validateData } from './store';

class MemStorage {
  m = new Map<string, string>();
  getItem(k: string) { return this.m.get(k) ?? null; }
  setItem(k: string, v: string) { this.m.set(k, v); }
  removeItem(k: string) { this.m.delete(k); }
  clear() { this.m.clear(); }
  key() { return null; }
  get length() { return this.m.size; }
}

function seed() {
  const { data, stock } = addStock(emptyData(), { name: '  예시전자 ', code: '', memo: undefined });
  let d = upsertTrade(data, { stockId: stock.id, date: '2026-01-02', side: 'BUY', price: 10000, quantity: 10, fee: 100 });
  d = upsertTrade(d, { stockId: stock.id, date: '2026-01-03', side: 'SELL', price: 9000, quantity: 5, fee: 50 });
  return { d, stock };
}

describe('store', () => {
  it('종목명 공백 정리·빈 코드 제거', () => {
    const { stock } = seed();
    expect(stock.name).toBe('예시전자');
    expect(stock.code).toBeUndefined();
  });

  it('저장 후 새로고침(재로드) 시 데이터 유지', () => {
    const s = new MemStorage() as unknown as Storage;
    const { d } = seed();
    saveData(d, s);
    const r = loadData(s);
    expect(r.error).toBeUndefined();
    expect(r.data.trades).toHaveLength(2);
  });

  it('같은 날짜 거래는 sequence 증가', () => {
    const { d, stock } = seed();
    const d2 = upsertTrade(d, { stockId: stock.id, date: '2026-01-02', side: 'BUY', price: 1, quantity: 1, fee: 0 });
    const same = d2.trades.filter((t) => t.date === '2026-01-02').map((t) => t.sequence);
    expect(same).toEqual([0, 1]);
  });

  it('초과 매도 거래 추가 차단', () => {
    const { d, stock } = seed();
    expect(() => upsertTrade(d, { stockId: stock.id, date: '2026-01-04', side: 'SELL', price: 1, quantity: 6, fee: 0 })).toThrow(OversellError);
  });

  it('매수 삭제로 이후 매도가 초과되면 차단', () => {
    const { d } = seed();
    const buy = d.trades.find((t) => t.side === 'BUY')!;
    expect(() => deleteTrade(d, buy.id)).toThrow(OversellError);
  });

  it('매수 수량 수정으로 초과 매도 생기면 차단', () => {
    const { d, stock } = seed();
    const buy = d.trades.find((t) => t.side === 'BUY')!;
    expect(() => upsertTrade(d, { stockId: stock.id, date: buy.date, side: 'BUY', price: 10000, quantity: 3, fee: 0 }, buy.id)).toThrow(OversellError);
  });

  it('종목 삭제 시 거래도 삭제', () => {
    const { d, stock } = seed();
    const d2 = deleteStock(d, stock.id);
    expect(d2.stocks).toHaveLength(0);
    expect(d2.trades).toHaveLength(0);
  });

  it('잘못된 참조·값 검출', () => {
    const { d } = seed();
    const bad = { ...d, trades: [...d.trades, { ...d.trades[0], id: 'x', stockId: 'nope', price: -1 }] };
    const errs = validateData(bad);
    expect(errs.some((e) => e.includes('없는 종목'))).toBe(true);
    expect(errs.some((e) => e.includes('가격'))).toBe(true);
  });

  it('손상된 저장 데이터는 오류 안내', () => {
    const s = new MemStorage() as unknown as Storage;
    s.setItem(STORAGE_KEY, '{broken');
    expect(loadData(s).error).toBeTruthy();
  });
});

describe('보유 현황으로 시작', () => {
  it('수량·평단 한 번 입력으로 평단 그대로', async () => {
    const { addStockWithHolding } = await import('./store');
    const { calculatePosition } = await import('./calc');
    const { data, stock } = addStockWithHolding(emptyData(), { name: '테스트' }, { quantity: 30, average: 9000 });
    const p = calculatePosition(data.trades.filter((t) => t.stockId === stock.id));
    expect(p.quantity).toBe(30);
    expect(p.averageCost).toBe(9000);
    expect(data.trades[0].source).toBe('OPENING');
  });
});
