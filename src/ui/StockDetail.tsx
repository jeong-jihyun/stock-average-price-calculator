import { useEffect, useMemo, useState } from 'react';
import { sortTrades } from '../core/calc';
import { qty, signedPct, signedWon, tone, won } from '../core/format';
import type { StockView } from '../core/portfolio';
import { deleteStock, setCurrentPrice } from '../core/store';
import type { Side, Trade } from '../core/types';
import { useStore } from '../useAppData';
import { Confirm, Field, parseNum } from './common';
import { Icon } from './Icon';
import { StockForm } from './StockForm';
import { Metric } from './StocksScreen';
import { TradeForm } from './TradeForm';

export function StockDetail({ view, onBack, onCalc }: { view: StockView; onBack: () => void; onCalc: () => void }) {
  const { data, apply, showToast, refreshQuotes, quotesLoading } = useStore();
  const { stock, position: p, unrealized: u } = view;
  const [tradeForm, setTradeForm] = useState<{ side: Side; trade?: Trade } | null>(null);
  const [editing, setEditing] = useState(false);
  const [askDelete, setAskDelete] = useState(false);
  const [priceText, setPriceText] = useState(stock.currentPrice != null ? String(stock.currentPrice) : '');
  const [priceErr, setPriceErr] = useState<string | null>(null);

  const trades = useMemo(() => sortTrades(data.trades.filter((t) => t.stockId === stock.id)).reverse(), [data.trades, stock.id]);
  const resultById = useMemo(() => new Map(p.realizedPnlByTrade.map((r) => [r.tradeId, r])), [p]);

  const savePrice = () => {
    const n = parseNum(priceText);
    if (n == null) {
      const e = apply((d) => setCurrentPrice(d, stock.id, undefined));
      if (!e) showToast('현재가를 지웠어요');
      setPriceErr(e);
      return;
    }
    if (Number.isNaN(n) || n <= 0) return setPriceErr('0보다 큰 숫자를 입력해 주세요.');
    const e = apply((d) => setCurrentPrice(d, stock.id, n));
    setPriceErr(e);
    if (!e) showToast('현재가를 저장했어요');
  };

  const loadClose = async () => {
    const msg = await refreshQuotes({ stockIds: [stock.id], force: true });
    showToast(msg);
  };
  // 자동 시세가 새로 들어오면 입력칸도 맞춘다
  useEffect(() => {
    if (stock.priceSource === 'AUTO' && stock.currentPrice != null) setPriceText(String(stock.currentPrice));
  }, [stock.priceSource, stock.currentPrice, stock.currentPriceUpdatedAt]);

  const updatedAt = stock.currentPriceUpdatedAt ? new Date(stock.currentPriceUpdatedAt).toLocaleString('ko-KR', { dateStyle: 'medium', timeStyle: 'short' }) : null;

  return (
    <section>
      <button className="back" onClick={onBack}>
        ‹ 내 종목
      </button>
      <div className="row-between head-row detail-head">
        <div className="title-block">
          <h1 className="heading">{stock.name}</h1>
          {(stock.code || stock.memo) && <p className="muted small sub-line">{[stock.code, stock.memo].filter(Boolean).join(' · ')}</p>}
        </div>
        <button className="btn secondary compact" onClick={() => setEditing(true)}>
          편집
        </button>
      </div>

      <div className="card summary">
        <Metric label="보유 수량" value={qty(p.quantity)} />
        <Metric label="평단 (이동평균)" value={p.averageCost != null ? won(p.averageCost) : '—'} hint="수수료 포함" />
        <Metric label="잔여 취득원가" value={won(p.remainingCost)} />
        <Metric label="실현손익" value={signedWon(p.realizedPnl)} tone={tone(p.realizedPnl)} hint="매도 수수료 차감" />
      </div>

      <div className="card">
        <h2 className="section-title">평가손익</h2>
        <form
          className="price-row"
          onSubmit={(e) => {
            e.preventDefault();
            savePrice();
          }}
        >
          <Field
            label={stock.priceSource === 'AUTO' ? '현재가 (전일 종가 자동)' : '현재가 (직접 입력)'}
            numeric
            suffix="원"
            value={priceText}
            onChange={(v) => {
              setPriceText(v);
              setPriceErr(null);
            }}
            error={priceErr}
            placeholder="예: 11000"
            hint={
              stock.priceSource === 'AUTO' && stock.priceBaseDate
                ? `${stock.priceBaseDate} 종가 자동 · 실시간 시세가 아니에요`
                : updatedAt
                  ? `${updatedAt} 직접 입력 · 실시간 시세가 아니에요`
                  : '직접 입력하거나 전일 종가를 불러오세요'
            }
          />
          <button type="submit" className="btn secondary price-save">
            저장
          </button>
        </form>
        {stock.code && (
          <button type="button" className="btn link-btn inline" onClick={loadClose} disabled={quotesLoading}>
            {quotesLoading ? '불러오는 중…' : '전일 종가 불러오기'}
          </button>
        )}
        {u.status === 'OK' ? (
          <dl className="kv result-kv">
            <dt>평가금액</dt>
            <dd>{won(u.marketValue)}</dd>
            <dt>평가손익</dt>
            <dd className={tone(u.unrealizedPnl)}>
              {signedWon(u.unrealizedPnl)} <span className="small">({signedPct(u.returnRate)})</span>
            </dd>
          </dl>
        ) : (
          <p className="muted small">{u.status === 'NO_POSITION' ? '보유 수량이 없어 평가손익이 없습니다.' : '현재가를 입력하면 평가손익을 계산합니다. (미입력 상태는 0원으로 계산하지 않아요)'}</p>
        )}
      </div>

      <div className="row-between list-head">
        <h2 className="section-title">거래내역 {trades.length}건</h2>
      </div>
      <div className="trade-actions">
        <button className="btn primary" onClick={() => setTradeForm({ side: 'BUY' })}>
          <Icon name="plus" size={18} /> 매수 기록
        </button>
        <button className="btn secondary" onClick={() => setTradeForm({ side: 'SELL' })} disabled={p.quantity <= 0}>
          매도 기록
        </button>
      </div>
      {p.quantity > 0 && (
        <button className="btn link-btn" onClick={onCalc}>
          이 종목으로 추가 매수·목표 평단 계산 ›
        </button>
      )}

      {trades.length === 0 ? (
        <p className="card muted">첫 매수 기록을 입력해 주세요. 여러 번 나눠 산 경우 체결별로 입력하면 정확해요.</p>
      ) : (
        <ul className="card trade-list">
          {trades.map((t) => {
            const r = resultById.get(t.id);
            return (
              <li key={t.id}>
                <button className="trade-row" onClick={() => setTradeForm({ side: t.side, trade: t })} aria-label={`${t.date} ${t.side === 'BUY' ? '매수' : '매도'} 거래 수정`}>
                  <div className="trade-main">
                    <div className="trade-top">
                      <span className={'side-tag ' + (t.source === 'OPENING' ? 'opening' : t.side === 'BUY' ? 'buy' : 'sell')}>{t.source === 'OPENING' ? '보유 현황' : t.side === 'BUY' ? '매수' : '매도'}</span>
                      <span className="trade-date">{t.date}</span>
                    </div>
                    <div className="detail">
                      {won(t.price)} × {qty(t.quantity)} · 수수료 {won(t.fee)}
                    </div>
                  </div>
                  <div className="stock-side">
                    {t.side === 'SELL' && r?.realizedPnl != null ? (
                      <>
                        <strong className={tone(r.realizedPnl)}>{signedWon(r.realizedPnl)}</strong>
                        <span className="detail">실현손익</span>
                      </>
                    ) : (
                      <>
                        <strong>{won(t.price * t.quantity + t.fee)}</strong>
                        <span className="detail">{r?.averageAfter != null ? `평단 ${won(r.averageAfter)}` : ''}</span>
                      </>
                    )}
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <p className="note">매도 시 현재 평단으로 원가를 나눠 계산하며, 매도 후 남은 주식의 평단은 바뀌지 않습니다.</p>

      {tradeForm && <TradeForm stock={stock} trade={tradeForm.trade} initialSide={tradeForm.side} onClose={() => setTradeForm(null)} />}
      {editing && (
        <StockForm
          stock={stock}
          onClose={() => setEditing(false)}
        />
      )}
      {editing === false && askDelete && (
        <Confirm
          title="종목 삭제"
          message={`‘${stock.name}’과 거래 ${trades.length}건을 모두 삭제할까요? 삭제 후에는 되돌릴 수 없어요. 필요하면 먼저 데이터 탭에서 백업하세요.`}
          confirmLabel="모두 삭제"
          danger
          onConfirm={() => {
            const e = apply((d) => deleteStock(d, stock.id));
            setAskDelete(false);
            if (!e) {
              showToast('종목을 삭제했어요');
              onBack();
            }
          }}
          onClose={() => setAskDelete(false)}
        />
      )}
      <button className="btn text-danger" onClick={() => setAskDelete(true)}>
        이 종목 삭제
      </button>
    </section>
  );
}
