import { useEffect, useMemo, useState } from 'react';
import { qty, signedPct, signedWon, tone, won } from '../core/format';
import { buildViews, summarize, type StockView } from '../core/portfolio';
import { useStore } from '../useAppData';
import { Icon } from './Icon';
import { StockDetail } from './StockDetail';
import { StockForm } from './StockForm';

/** PC 넓은 화면(1100px 이상)에서는 목록과 상세를 나란히 보여준다 */
function useWide(): boolean {
  const q = '(min-width: 1100px)';
  const [wide, setWide] = useState(() => typeof window !== 'undefined' && window.matchMedia(q).matches);
  useEffect(() => {
    const m = window.matchMedia(q);
    const on = () => setWide(m.matches);
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, []);
  return wide;
}

export function StocksScreen({ selectedId, onSelect, onCalc }: { selectedId: string | null; onSelect: (id: string | null) => void; onCalc: (id: string) => void }) {
  const { data, refreshQuotes, quotesLoading, showToast } = useStore();
  const [adding, setAdding] = useState(false);
  const [query, setQuery] = useState('');

  const views = useMemo(() => buildViews(data), [data]);
  const sum = useMemo(() => summarize(views), [views]);
  const wide = useWide();
  // 넓은 화면에서는 선택이 없으면 첫 종목을 오른쪽에 보여준다
  const selected = views.find((v) => v.stock.id === selectedId) ?? (wide ? views[0] : undefined);

  const q = query.trim().toLowerCase();
  const filtered = q ? views.filter((v) => v.stock.name.toLowerCase().includes(q) || (v.stock.code ?? '').toLowerCase().includes(q)) : views;

  const detail = selected ? <StockDetail key={selected.stock.id} view={selected} onBack={() => onSelect(null)} onCalc={() => onCalc(selected.stock.id)} /> : null;
  if (!wide && detail) return detail;

  const list = (
    <section>
      <div className="row-between head-row">
        <div>
          <div className="eyebrow">PORTFOLIO</div>
          <h1 className="heading">내 종목</h1>
        </div>
        {views.length > 0 && (
          <button className="btn secondary compact" onClick={() => setAdding(true)}>
            <Icon name="plus" size={18} /> 종목 추가
          </button>
        )}
      </div>

      <div className="card summary">
        <Metric label="보유 종목" value={`${sum.holdingCount}개`} hint={sum.stockCount > sum.holdingCount ? `전체 ${sum.stockCount}개` : undefined} />
        <Metric label="총 매입원가" value={won(sum.totalCost)} hint="보유분 잔여 원가" />
        <Metric
          label="평가손익"
          value={sum.unrealizedPnl == null ? '—' : signedWon(sum.unrealizedPnl)}
          tone={sum.unrealizedPnl == null ? undefined : tone(sum.unrealizedPnl)}
          hint={
            sum.holdingCount === 0
              ? '보유 종목 없음'
              : sum.unrealizedPnl == null
              ? '현재가 미입력'
              : sum.missingPriceCount > 0
                ? `${sum.missingPriceCount}개 종목 현재가 미입력 제외`
                : sum.unrealizedCost > 0
                  ? signedPct((sum.unrealizedPnl / sum.unrealizedCost) * 100)
                  : undefined
          }
        />
        <Metric label="실현손익" value={signedWon(sum.realizedPnl)} tone={tone(sum.realizedPnl)} hint="매도 수수료 차감" />
      </div>

      {views.length === 0 ? (
        <div className="card empty">
          <div className="empty-icon">
            <Icon name="list" size={28} />
          </div>
          <h2 className="section-title">아직 등록한 종목이 없어요</h2>
          <p className="muted">종목을 추가하고 매수·매도 기록을 입력하면 평단과 손익을 계산해 드립니다.</p>
          <button className="btn primary" onClick={() => setAdding(true)}>
            <Icon name="plus" size={18} /> 종목 추가
          </button>
        </div>
      ) : (
        <>
          {views.length >= 4 && (
            <div className="search">
              <label htmlFor="stock-search" className="sr-only">
                종목 검색
              </label>
              <input id="stock-search" type="search" placeholder="종목명·코드 검색" value={query} onChange={(e) => setQuery(e.target.value)} />
            </div>
          )}
          <div className="row-between list-title">
            <h2 className="section-title">종목 {filtered.length}개</h2>
            {views.some((v) => v.stock.code) && (
              <button className="btn text-btn" disabled={quotesLoading} onClick={async () => showToast(await refreshQuotes())}>
                {quotesLoading ? '불러오는 중…' : '현재가 새로고침'}
              </button>
            )}
          </div>
          {filtered.length === 0 ? (
            <p className="muted card">‘{query}’에 맞는 종목이 없어요.</p>
          ) : (
            <ul className="card stock-list">
              {filtered.map((v) => (
                <StockRow key={v.stock.id} v={v} active={wide && selected?.stock.id === v.stock.id} onClick={() => onSelect(v.stock.id)} />
              ))}
            </ul>
          )}
          <p className="note">평가손익은 공공데이터 전일 종가 또는 직접 입력한 현재가 기준이며 실시간 시세가 아닙니다.</p>
        </>
      )}

      {adding && <StockForm onClose={() => setAdding(false)} onSaved={(id) => onSelect(id)} />}
    </section>
  );

  if (!wide || views.length === 0) return list;
  return (
    <div className="split">
      <div className="split-list">{list}</div>
      <div className="split-detail">{detail}</div>
    </div>
  );
}

function StockRow({ v, onClick, active }: { v: StockView; onClick: () => void; active?: boolean }) {
  const { stock, position: p, unrealized: u } = v;
  return (
    <li>
      <button className={'stock-row' + (active ? ' active' : '')} onClick={onClick} aria-current={active ? 'true' : undefined}>
        <div className="stock-main">
          <div className="ticker">
            <span className="ticker-name">{stock.name}</span>
            {stock.code && <span className="code">{stock.code}</span>}
          </div>
          <div className="detail">
            {p.quantity > 0 ? `${qty(p.quantity)} · 평단 ${won(p.averageCost!)}` : v.tradeCount === 0 ? '거래 기록 없음' : '보유 없음 (전량 매도)'}
          </div>
        </div>
        <div className="stock-side">
          {u.status === 'OK' ? (
            <>
              <strong className={tone(u.unrealizedPnl)}>{signedWon(u.unrealizedPnl)}</strong>
              <span className="detail">{signedPct(u.returnRate)}</span>
            </>
          ) : u.status === 'NO_PRICE' ? (
            <span className="detail">현재가 미입력</span>
          ) : (
            <>
              <strong className={tone(p.realizedPnl)}>{signedWon(p.realizedPnl)}</strong>
              <span className="detail">실현손익</span>
            </>
          )}
        </div>
      </button>
    </li>
  );
}

export function Metric({ label, value, hint, tone }: { label: string; value: string; hint?: string; tone?: string }) {
  return (
    <div className="metric">
      <small>{label}</small>
      <strong className={tone}>{value}</strong>
      {hint && <span className="metric-hint">{hint}</span>}
    </div>
  );
}
