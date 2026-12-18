import { useMemo, useState } from 'react';
import { QTY_EPSILON, simulateBuy, solveTargetAverage } from '../core/calc';
import { qty, signedWon, won } from '../core/format';
import { buildViews } from '../core/portfolio';
import { useStore } from '../useAppData';
import { Field, parseNum } from './common';

type Mode = 'buy' | 'target';
const MANUAL = '__manual__';

export function CalcScreen({ initialStockId }: { initialStockId?: string | null }) {
  const { data } = useStore();
  const views = useMemo(() => buildViews(data).filter((v) => v.position.quantity > QTY_EPSILON), [data]);

  const [mode, setMode] = useState<Mode>('buy');
  const [sel, setSel] = useState<string>(() =>
    initialStockId && views.some((v) => v.stock.id === initialStockId) ? initialStockId : views[0]?.stock.id ?? MANUAL,
  );
  // 직접 입력 모드
  const [mQty, setMQty] = useState('');
  const [mAvg, setMAvg] = useState('');
  // 공통 입력
  const [price, setPrice] = useState('');
  const [quantity, setQuantity] = useState('');
  const [fee, setFee] = useState('0');
  const [target, setTarget] = useState('');

  const view = views.find((v) => v.stock.id === sel);
  const nq = parseNum(mQty);
  const na = parseNum(mAvg);

  const manualErr = {
    qty: sel === MANUAL && mQty !== '' && !(nq != null && nq > 0) ? '0보다 큰 숫자를 입력해 주세요.' : null,
    avg: sel === MANUAL && mAvg !== '' && !(na != null && na > 0) ? '0보다 큰 숫자를 입력해 주세요.' : null,
  };

  // 기준 보유 정보
  const base = view
    ? { quantity: view.position.quantity, remainingCost: view.position.remainingCost, averageCost: view.position.averageCost }
    : nq != null && nq > 0 && na != null && na > 0
      ? { quantity: nq, remainingCost: nq * na, averageCost: na }
      : sel === MANUAL && mQty === '' && mAvg === ''
        ? { quantity: 0, remainingCost: 0, averageCost: null }
        : null;

  const p = parseNum(price);
  const q = parseNum(quantity);
  const f = parseNum(fee);
  const t = parseNum(target);
  const posErr = (v: number | null, raw: string) => (raw === '' ? null : v == null || Number.isNaN(v) || v <= 0 ? '0보다 큰 숫자를 입력해 주세요.' : null);
  const feeErr = f == null ? '없으면 0을 입력해 주세요.' : Number.isNaN(f) || f < 0 ? '0 이상으로 입력해 주세요.' : null;
  const errs = { price: posErr(p, price), qty: posErr(q, quantity), target: posErr(t, target), fee: feeErr };

  const buyResult = useMemo(() => {
    if (mode !== 'buy' || !base || errs.price || errs.qty || errs.fee || p == null || q == null) return null;
    return simulateBuy(base, p, q, f!);
  }, [mode, base?.quantity, base?.remainingCost, p, q, f, errs.price, errs.qty, errs.fee]); // eslint-disable-line react-hooks/exhaustive-deps

  const targetResult = useMemo(() => {
    if (mode !== 'target' || !base || errs.price || errs.target || errs.fee || p == null || t == null) return null;
    return solveTargetAverage(base, t, p, f!);
  }, [mode, base?.quantity, base?.remainingCost, p, t, f, errs.price, errs.target, errs.fee]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <section>
      <div className="eyebrow">SIMULATOR</div>
      <h1 className="heading">추가 매수 · 목표 평단</h1>

      <div className="segment tabs2" role="tablist" aria-label="계산 종류">
        <button role="tab" aria-selected={mode === 'buy'} className={mode === 'buy' ? 'on' : ''} onClick={() => setMode('buy')}>
          추가 매수
        </button>
        <button role="tab" aria-selected={mode === 'target'} className={mode === 'target' ? 'on' : ''} onClick={() => setMode('target')}>
          목표 평단
        </button>
      </div>

      <div className="calc-grid">
        <div>
          <div className="card">
            <h2 className="section-title">현재 보유</h2>
            <div className="field">
              <label htmlFor="calc-stock">종목</label>
              <select id="calc-stock" className="select" value={sel} onChange={(e) => setSel(e.target.value)}>
                {views.map((v) => (
                  <option key={v.stock.id} value={v.stock.id}>
                    {v.stock.name}
                  </option>
                ))}
                <option value={MANUAL}>직접 입력 (기록 없이 계산)</option>
              </select>
            </div>
            {view ? (
              <dl className="kv readonly">
                <dt>보유 수량</dt>
                <dd>{qty(view.position.quantity)}</dd>
                <dt>현재 평단</dt>
                <dd>{won(view.position.averageCost!)}</dd>
                <dt>잔여 취득원가</dt>
                <dd>{won(view.position.remainingCost)}</dd>
              </dl>
            ) : (
              <div className="grid2">
                <Field label="보유 수량" numeric suffix="주" value={mQty} onChange={setMQty} error={manualErr.qty} placeholder="0" />
                <Field label="현재 평단" numeric suffix="원" value={mAvg} onChange={setMAvg} error={manualErr.avg} placeholder="0" hint="수수료 포함 평단" />
              </div>
            )}
            {views.length === 0 && <p className="muted small">보유 종목이 없어 직접 입력으로 계산해요. 종목 탭에서 거래를 기록하면 여기서 고를 수 있어요.</p>}
          </div>

          <div className="card">
            <h2 className="section-title">{mode === 'buy' ? '추가 매수 조건' : '목표 조건'}</h2>
            {mode === 'target' && <Field label="목표 평단" numeric suffix="원" value={target} onChange={setTarget} error={errs.target} placeholder="0" />}
            <div className={mode === 'buy' ? 'grid2' : ''}>
              <Field label="예정 매수가" numeric suffix="원" value={price} onChange={setPrice} error={errs.price} placeholder="0" />
              {mode === 'buy' && <Field label="매수 수량" numeric suffix="주" value={quantity} onChange={setQuantity} error={errs.qty} placeholder="0" />}
            </div>
            <Field label="예상 수수료" numeric suffix="원" value={fee} onChange={setFee} error={errs.fee} hint="총 매수 수수료(원). 평단 계산에 포함돼요." />
          </div>
        </div>

        <div className="card result-card" aria-live="polite">
          <div className="row-between">
            <h2 className="section-title">계산 결과</h2>
            <span className="pill">시뮬레이션</span>
          </div>
          {mode === 'buy' ? (
            !buyResult ? (
              <p className="muted">예정 매수가와 수량을 입력하면 추가 후 평단을 보여 드려요.</p>
            ) : (
              <>
                <div className="big-result">
                  <small>추가 후 예상 평단</small>
                  <strong>{won(buyResult.newAverageCost)}</strong>
                  {buyResult.averageChange != null && (
                    <span className="detail">
                      현재 평단 대비 {signedWon(buyResult.averageChange)}
                      {Math.round(buyResult.averageChange) < 0 ? ' (낮아짐)' : Math.round(buyResult.averageChange) > 0 ? ' (높아짐)' : ''}
                    </span>
                  )}
                </div>
                <dl className="kv">
                  <dt>추가 매수금액(수수료 포함)</dt>
                  <dd>{won(buyResult.additionalCost)}</dd>
                  <dt>추가 후 보유 수량</dt>
                  <dd>{qty(buyResult.totalQuantity)}</dd>
                  <dt>추가 후 총 취득원가</dt>
                  <dd>{won(buyResult.totalCost)}</dd>
                </dl>
              </>
            )
          ) : !targetResult ? (
            <p className="muted">목표 평단과 예정 매수가를 입력하면 필요한 수량을 계산해요.</p>
          ) : !targetResult.possible ? (
            <div className="impossible" role="status">
              <strong>계산할 수 없어요</strong>
              <p>{targetResult.message}</p>
              {base?.averageCost != null && (
                <p className="small">
                  현재 평단 {won(base.averageCost)} · 예정 매수가 {won(p!)}
                </p>
              )}
            </div>
          ) : (
            <>
              <div className="big-result">
                <small>필요한 추가 매수 수량</small>
                <strong>{qty(targetResult.integerQuantity)}</strong>
                {Math.abs(targetResult.exactQuantity - targetResult.integerQuantity) > 1e-6 && (
                  <span className="detail">소수점 주식이면 약 {qty(Math.round(targetResult.exactQuantity * 1e4) / 1e4)}</span>
                )}
              </div>
              <dl className="kv">
                <dt>총 매수금액(수수료 포함)</dt>
                <dd>{won(targetResult.totalAmount)}</dd>
                <dt>실제 예상 평단</dt>
                <dd>{won(targetResult.actualAverage)}</dd>
                <dt>추가 후 보유 수량</dt>
                <dd>{qty((base?.quantity ?? 0) + targetResult.integerQuantity)}</dd>
              </dl>
              <p className="note">정수 수량으로 올림해 다시 계산한 평단이라 목표와 정확히 같지 않을 수 있어요.</p>
            </>
          )}
          <p className="note result-note">실제 거래로 저장되지 않아요. 체결 후 종목 탭에서 기록해 주세요.</p>
        </div>
      </div>
    </section>
  );
}
