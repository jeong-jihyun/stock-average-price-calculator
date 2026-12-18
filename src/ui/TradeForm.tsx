import { useMemo, useState } from 'react';
import { calculatePosition, OversellError, QTY_EPSILON, sortTrades } from '../core/calc';
import { qty, signedWon, won } from '../core/format';
import { deleteTrade, nextSequence, todayLocal, upsertTrade } from '../core/store';
import type { Side, Stock, Trade } from '../core/types';
import { errorMessage, useStore } from '../useAppData';
import { Confirm, Field, Modal, parseNum } from './common';

export function TradeForm({ stock, trade, initialSide = 'BUY', onClose }: { stock: Stock; trade?: Trade; initialSide?: Side; onClose: () => void }) {
  const { data, apply, showToast } = useStore();
  const [side, setSide] = useState<Side>(trade?.side ?? initialSide);
  const [date, setDate] = useState(trade?.date ?? todayLocal());
  const [price, setPrice] = useState(trade ? String(trade.price) : '');
  const [quantity, setQuantity] = useState(trade ? String(trade.quantity) : '');
  const [fee, setFee] = useState(trade ? String(trade.fee) : '0');
  const [touched, setTouched] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [askDelete, setAskDelete] = useState(false);

  const others = useMemo(() => data.trades.filter((t) => t.stockId === stock.id && t.id !== trade?.id), [data.trades, stock.id, trade?.id]);

  const p = parseNum(price);
  const q = parseNum(quantity);
  const f = parseNum(fee);
  const validDate = /^\d{4}-\d{2}-\d{2}$/.test(date);

  // 이 날짜(같은 날 기존 거래 뒤) 기준 매도 가능 수량
  const available = useMemo(() => {
    if (!validDate) return 0;
    const before = sortTrades(others).filter((t) => t.date <= date);
    try {
      return calculatePosition(before).quantity;
    } catch {
      return 0;
    }
  }, [others, date, validDate]);

  const errors = {
    date: !validDate ? '거래일을 선택해 주세요.' : null,
    price: p == null ? '가격을 입력해 주세요.' : Number.isNaN(p) ? '숫자만 입력해 주세요.' : p <= 0 ? '0보다 큰 가격을 입력해 주세요.' : null,
    quantity:
      q == null
        ? '수량을 입력해 주세요.'
        : Number.isNaN(q)
          ? '숫자만 입력해 주세요.'
          : q <= 0
            ? '0보다 큰 수량을 입력해 주세요.'
            : side === 'SELL' && q > available + QTY_EPSILON
              ? `이 날짜 기준 매도 가능 수량은 ${qty(available)}입니다.`
              : null,
    fee: f == null ? '수수료를 입력해 주세요. 없으면 0' : Number.isNaN(f) ? '숫자만 입력해 주세요.' : f < 0 ? '0 이상으로 입력해 주세요.' : null,
  };
  const valid = !Object.values(errors).some(Boolean);

  // 저장 전 예상 결과
  const preview = useMemo(() => {
    if (!valid) return null;
    const temp: Trade = {
      id: '__preview__',
      stockId: stock.id,
      date,
      sequence: trade && trade.date === date ? trade.sequence : nextSequence(others, stock.id, date),
      side,
      price: p!,
      quantity: q!,
      fee: f!,
    };
    try {
      const pos = calculatePosition([...others, temp]);
      const r = pos.realizedPnlByTrade.find((x) => x.tradeId === temp.id)!;
      return { pos, r, error: null as string | null };
    } catch (e) {
      return { pos: null, r: null, error: e instanceof OversellError ? '이 거래를 저장하면 이후 매도 거래가 보유 수량을 넘게 됩니다.' : errorMessage(e) };
    }
  }, [valid, others, stock.id, date, side, p, q, f, trade]);

  const submit = () => {
    setTouched(true);
    if (!valid || preview?.error) return;
    const e = apply((d) => upsertTrade(d, { stockId: stock.id, date, side, price: p!, quantity: q!, fee: f! }, trade?.id));
    if (e) return setErr(e);
    showToast(trade ? '거래를 수정했어요' : '거래를 저장했어요');
    onClose();
  };

  const remove = () => {
    const e = apply((d) => deleteTrade(d, trade!.id));
    if (e) {
      setAskDelete(false);
      return setErr(e);
    }
    showToast('거래를 삭제했어요');
    onClose();
  };

  const show = (k: keyof typeof errors) => (touched || (k === 'quantity' && side === 'SELL' && q != null) ? errors[k] : null);

  if (askDelete)
    return (
      <Confirm
        title="거래 삭제"
        message={`${trade!.date} ${trade!.side === 'BUY' ? '매수' : '매도'} ${qty(trade!.quantity)} 거래를 삭제할까요? 삭제하면 평단과 손익이 다시 계산됩니다.`}
        confirmLabel="삭제"
        danger
        onConfirm={remove}
        onClose={() => setAskDelete(false)}
      />
    );

  return (
    <Modal
      title={`${stock.name} · ${trade ? '거래 수정' : '거래 입력'}`}
      onClose={onClose}
      footer={
        <>
          {trade && (
            <button className="btn ghost-danger" onClick={() => setAskDelete(true)}>
              삭제
            </button>
          )}
          <button className="btn secondary" onClick={onClose}>
            취소
          </button>
          <button className="btn primary" onClick={submit} disabled={touched && (!valid || !!preview?.error)}>
            저장
          </button>
        </>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <div className="segment" role="radiogroup" aria-label="거래 유형">
          {(['BUY', 'SELL'] as Side[]).map((s) => (
            <button key={s} type="button" role="radio" aria-checked={side === s} className={side === s ? 'on' : ''} onClick={() => setSide(s)}>
              {s === 'BUY' ? '매수' : '매도'}
            </button>
          ))}
        </div>

        <Field label="거래일" type="date" required value={date} onChange={setDate} error={show('date')} />
        <div className="grid2">
          <Field label="체결 가격" numeric required suffix="원" value={price} onChange={setPrice} error={show('price')} placeholder="0" />
          <Field
            label="수량"
            numeric
            required
            suffix="주"
            value={quantity}
            onChange={setQuantity}
            error={show('quantity')}
            placeholder="0"
            hint={side === 'SELL' ? `매도 가능 ${qty(available)}` : '소수점 가능'}
          />
        </div>
        <Field
          label={side === 'BUY' ? '매수 수수료' : '매도 수수료·세금'}
          numeric
          required
          suffix="원"
          value={fee}
          onChange={setFee}
          error={show('fee')}
          hint={side === 'BUY' ? '취득원가에 포함됩니다.' : '실현손익에서 차감됩니다. 세금은 자동 계산하지 않아요.'}
        />

        <div className="preview" aria-live="polite">
          <small>저장하면 이렇게 바뀌어요</small>
          {!preview ? (
            <p className="muted small">가격·수량·수수료를 입력하면 예상 결과를 보여 드려요.</p>
          ) : preview.error ? (
            <p className="form-error">{preview.error}</p>
          ) : side === 'BUY' ? (
            <dl className="kv">
              <dt>매수금액(수수료 포함)</dt>
              <dd>{won(p! * q! + f!)}</dd>
              <dt>거래 후 보유</dt>
              <dd>{qty(preview.r!.quantityAfter)}</dd>
              <dt>거래 후 평단</dt>
              <dd>{preview.r!.averageAfter != null ? won(preview.r!.averageAfter) : '—'}</dd>
            </dl>
          ) : (
            <dl className="kv">
              <dt>배분 취득원가</dt>
              <dd>{won(preview.r!.allocatedCost!)}</dd>
              <dt>실현손익</dt>
              <dd className={preview.r!.realizedPnl! > 0 ? 'positive' : preview.r!.realizedPnl! < 0 ? 'negative' : ''}>{signedWon(preview.r!.realizedPnl!)}</dd>
              <dt>남은 수량 · 평단</dt>
              <dd>
                {qty(preview.r!.quantityAfter)} · {preview.r!.averageAfter != null ? won(preview.r!.averageAfter) : '—'}
              </dd>
            </dl>
          )}
        </div>
        {err && (
          <p className="form-error" role="alert">
            {err}
          </p>
        )}
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}
