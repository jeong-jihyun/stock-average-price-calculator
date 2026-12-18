import { useMemo } from 'react';
import { calculatePosition, calculateUnrealized, simulateBuy, solveTargetAverage } from '../core/calc';
import { qty, signedPct, signedWon, won } from '../core/format';
import type { Trade } from '../core/types';
import { Icon } from './Icon';

interface Check {
  label: string;
  expected: string;
  actual: string;
}

/** 기능 정의서 v1.1 수용 테스트를 실제 계산 엔진으로 실행해 보여준다 */
function runChecks(): Check[] {
  const base = { stockId: 'demo', fee: 0, sequence: 0 };
  const buy: Trade = { ...base, id: 'b', date: '2026-01-02', side: 'BUY', price: 10000, quantity: 10, fee: 100 };
  const sell: Trade = { ...base, id: 's', date: '2026-01-03', side: 'SELL', price: 9000, quantity: 5, fee: 50 };
  const p1 = calculatePosition([buy]);
  const p2 = calculatePosition([buy, sell]);
  const sr = p2.realizedPnlByTrade.find((r) => r.tradeId === 's')!;
  const u = calculateUnrealized(p2, 11000);
  const sim = simulateBuy({ quantity: 30, remainingCost: 270000, averageCost: 9000 }, 7000, 20, 0);
  const tgt = solveTargetAverage({ quantity: 30, remainingCost: 270000, averageCost: 9000 }, 8000, 7000, 0);

  return [
    { label: '10주×10,000원 + 수수료 100원 → 원가', expected: '100,100원', actual: won(p1.remainingCost) },
    { label: '매수 후 평단', expected: '10,010원', actual: won(p1.averageCost ?? 0) },
    { label: '5주×9,000원 매도(수수료 50원) → 배분원가', expected: '50,050원', actual: won(sr.allocatedCost ?? 0) },
    { label: '실현손익', expected: '−5,100원', actual: signedWon(sr.realizedPnl ?? 0) },
    { label: '잔여 수량 · 평단', expected: '5주 · 10,010원', actual: `${qty(p2.quantity)} · ${won(p2.averageCost ?? 0)}` },
    { label: '현재가 11,000원 → 평가손익', expected: '+4,950원', actual: u.status === 'OK' ? signedWon(u.unrealizedPnl) : '-' },
    { label: '평가수익률', expected: '+9.89%', actual: u.status === 'OK' ? signedPct(u.returnRate) : '-' },
    { label: '현재가 미입력 시', expected: '미계산', actual: calculateUnrealized(p2, undefined).status === 'NO_PRICE' ? '미계산' : '0원' },
    { label: '30주·평단 9,000원에 7,000원×20주 추가 → 평단', expected: '8,200원', actual: won(sim.newAverageCost) },
    { label: '목표 평단 8,000원 (예정가 7,000원) → 필요 수량', expected: '30주', actual: tgt.possible ? qty(tgt.integerQuantity) : '불가' },
  ];
}

export function DataScreen() {
  const checks = useMemo(runChecks, []);
  const passed = checks.filter((c) => c.expected === c.actual).length;

  return (
    <section>
      <div className="eyebrow">DATA &amp; RULES</div>
      <h1 className="heading">기록과 계산 기준</h1>

      <div className="card">
        <h2 className="section-title">계산 기준 · 이동평균법</h2>
        <Rule title="매수" formula="매수금액 + 매수 수수료" desc="수수료를 취득원가에 포함합니다." />
        <Rule title="매도" formula="매도대금 − 매도 수수료 − 배분 취득원가" desc="현재 평단으로 원가를 배분합니다. 매도 후 남은 주식의 평단은 그대로입니다." />
        <Rule title="평가손익" formula="직접 입력한 현재가 × 보유수량 − 잔여 취득원가" desc="현재가를 입력하지 않으면 평가손익을 계산하지 않습니다." last />
      </div>

      <div className="card">
        <div className="row-between">
          <h2 className="section-title">계산 엔진 점검</h2>
          <span className={'badge ' + (passed === checks.length ? 'ok' : 'fail')}>
            {passed === checks.length && <Icon name="check" size={14} />}
            {passed}/{checks.length} 통과
          </span>
        </div>
        <p className="muted small">설계서(기능 정의서 v1.1)의 수용 테스트를 실제 계산 엔진으로 실행한 결과입니다.</p>
        <ul className="checks">
          {checks.map((c) => {
            const ok = c.expected === c.actual;
            return (
              <li key={c.label}>
                <span className="check-label">{c.label}</span>
                <span className={'check-value ' + (ok ? 'ok' : 'fail')}>
                  {c.actual}
                  <span className="sr-only">{ok ? ' 일치' : ` 불일치, 기대값 ${c.expected}`}</span>
                </span>
              </li>
            );
          })}
        </ul>
      </div>

      <div className="card">
        <h2 className="section-title">백업 · 복원</h2>
        <p className="muted">CSV 내보내기와 JSON 백업·복원은 4단계에서 연결됩니다.</p>
      </div>
    </section>
  );
}

function Rule({ title, formula, desc, last }: { title: string; formula: string; desc: string; last?: boolean }) {
  return (
    <div className={'rule-item' + (last ? ' last' : '')}>
      <small>{title}</small>
      <strong>{formula}</strong>
      <p>{desc}</p>
    </div>
  );
}
