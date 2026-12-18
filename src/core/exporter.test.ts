import { parseBackup, toBackupJSON, toCSV } from './exporter';
import { addStock, emptyData, upsertTrade } from './store';

function sample() {
  const { data, stock } = addStock(emptyData(), { name: '=위험,종목"명', code: '005930' });
  let d = upsertTrade(data, { stockId: stock.id, date: '2026-01-02', side: 'BUY', price: 10000, quantity: 10, fee: 100 });
  d = upsertTrade(d, { stockId: stock.id, date: '2026-01-03', side: 'SELL', price: 9000, quantity: 5, fee: 50 });
  return d;
}

describe('CSV', () => {
  it('BOM·헤더·실현손익·수식 주입 방지·따옴표 이스케이프', () => {
    const csv = toCSV(sample());
    expect(csv.startsWith('\uFEFF종목명,')).toBe(true);
    const rows = csv.trim().split('\r\n');
    expect(rows).toHaveLength(3);
    expect(rows[1].startsWith('"\'=위험,종목""명"')).toBe(true);
    expect(rows[2]).toContain(',매도,9000,5,50,45000,50050,-5100,5,10010,직접 입력');
  });
});

describe('JSON 백업·복원', () => {
  it('왕복 시 데이터 동일', () => {
    const d = sample();
    const r = parseBackup(toBackupJSON(d));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.data).toEqual(d);
      expect(r.tradeCount).toBe(2);
    }
  });

  it('깨진 파일·다른 앱·잘못된 참조 거부', () => {
    expect(parseBackup('{oops').ok).toBe(false);
    expect(parseBackup(JSON.stringify({ app: 'other', data: emptyData() })).ok).toBe(false);
    const d = sample();
    const bad = { ...d, trades: [...d.trades, { ...d.trades[0], id: d.trades[0].id }] };
    const r = parseBackup(JSON.stringify(bad));
    expect(r.ok).toBe(false);
  });

  it('초과 매도 데이터 거부', () => {
    const d = sample();
    const bad = { ...d, trades: d.trades.filter((t) => t.side === 'SELL') };
    const r = parseBackup(JSON.stringify(bad));
    expect(r.ok).toBe(false);
  });
});
