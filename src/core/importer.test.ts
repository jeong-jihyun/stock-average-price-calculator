import { calculatePosition } from './calc';
import { applyImport, planImport, type Fill } from './importer';
import { addStock, emptyData, validateData } from './store';

const f = (p: Partial<Fill>): Fill => ({ externalId: Math.random().toString(), date: '2026-01-02', time: '09:00:00', side: 'BUY', code: '005930', name: '삼성전자', quantity: 10, price: 10000, amount: 100000, ...p });
const rates = { buy: 0.015, sell: 0.015, sellTax: 0 };

describe('연동 가져오기', () => {
  it('새 종목 생성·수수료 추정·같은 날 순서', () => {
    const plan = planImport(emptyData(), [f({ externalId: 'a', time: '10:00:00' }), f({ externalId: 'b', side: 'SELL', quantity: 4, amount: 44000, price: 11000, time: '14:00:00' })], rates);
    expect(plan.newStocks).toHaveLength(1);
    expect(plan.importable).toBe(2);
    const d = applyImport(emptyData(), plan);
    expect(validateData(d)).toEqual([]);
    const t = d.trades;
    expect(t[0].fee).toBe(15);
    expect(t[1].sequence).toBe(1);
    expect(calculatePosition(t).quantity).toBe(6);
  });

  it('기존 종목코드로 매칭, 이미 가져온 체결은 건너뜀', () => {
    const { data } = addStock(emptyData(), { name: '내가 등록한 삼성', code: '005930' });
    const once = applyImport(data, planImport(data, [f({ externalId: 'a' })], rates));
    const plan2 = planImport(once, [f({ externalId: 'a' }), f({ externalId: 'c', date: '2026-01-05' })], rates);
    expect(plan2.newStocks).toHaveLength(0);
    expect(plan2.duplicates).toBe(1);
    expect(plan2.importable).toBe(1);
  });

  it('기간 밖 매수로 초과 매도가 되면 그 종목만 막음', () => {
    const plan = planImport(emptyData(), [f({ externalId: 's', side: 'SELL', quantity: 5 }), f({ externalId: 'x', code: '000660', name: 'SK하이닉스' })], rates);
    expect(plan.stocks.find((s) => s.code === '005930')!.error).toBeTruthy();
    expect(plan.importable).toBe(1);
    expect(plan.blocked).toBe(1);
    expect(applyImport(emptyData(), plan).stocks.map((s) => s.code)).toEqual(['000660']);
  });
});
