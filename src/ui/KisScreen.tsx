import { useMemo, useState } from 'react';
import { ApiError, kisFills, kisToken } from '../api';
import { qty, won } from '../core/format';
import { applyImport, planImport, type Fill, type ImportPlan } from '../core/importer';
import { todayLocal } from '../core/store';
import { clearKis, defaultKis, loadKis, maskAccount, saveKis, tokenValid, type KisSettings } from '../kisSettings';
import { useStore } from '../useAppData';
import { Confirm, Field, parseNum } from './common';

function yearAgo(): string {
  const d = new Date();
  d.setFullYear(d.getFullYear() - 1);
  d.setDate(d.getDate() + 1);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function KisScreen({ onDone }: { onDone: () => void }) {
  const { data, apply, showToast, refreshQuotes } = useStore();
  const [k, setK] = useState<KisSettings>(loadKis);
  const [editing, setEditing] = useState(() => !loadKis().appkey);
  const [busy, setBusy] = useState<null | 'connect' | 'fetch'>(null);
  const [err, setErr] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);

  const [start, setStart] = useState(yearAgo());
  const [end, setEnd] = useState(todayLocal());
  const [fills, setFills] = useState<Fill[] | null>(null);
  const [truncated, setTruncated] = useState(false);
  const [askClear, setAskClear] = useState(false);

  const [rateBuy, setRateBuy] = useState(String(k.rates.buy));
  const [rateSell, setRateSell] = useState(String(k.rates.sell));
  const [rateTax, setRateTax] = useState(String(k.rates.sellTax));

  const update = (patch: Partial<KisSettings>) => {
    const next = { ...k, ...patch };
    setK(next);
    saveKis(next);
  };

  const credErr = {
    appkey: !k.appkey.trim() ? '앱키를 입력해 주세요.' : null,
    appsecret: !k.appsecret.trim() ? '앱시크릿을 입력해 주세요.' : null,
    account: !/^\d{8}-?\d{2}$/.test(k.account.trim()) ? '계좌번호 10자리를 입력해 주세요. (예: 12345678-01)' : null,
  };

  const rates = { buy: parseNum(rateBuy), sell: parseNum(rateSell), sellTax: parseNum(rateTax) };
  const rateErr = (v: number | null) => (v == null || Number.isNaN(v) || v < 0 || v > 5 ? '0~5 사이 % 값' : null);
  const ratesOk = !rateErr(rates.buy) && !rateErr(rates.sell) && !rateErr(rates.sellTax);

  const plan: ImportPlan | null = useMemo(
    () => (fills && ratesOk ? planImport(data, fills, { buy: rates.buy!, sell: rates.sell!, sellTax: rates.sellTax! }) : null),
    [fills, data, ratesOk, rates.buy, rates.sell, rates.sellTax],
  );

  const connect = async () => {
    setTouched(true);
    if (Object.values(credErr).some(Boolean)) return;
    setBusy('connect');
    setErr(null);
    try {
      const r = await kisToken({ env: k.env, appkey: k.appkey.trim(), appsecret: k.appsecret.trim() });
      update({ token: r.token, tokenExpiresAt: r.expiresAt, appkey: k.appkey.trim(), appsecret: k.appsecret.trim(), account: k.account.trim() });
      setEditing(false);
      showToast('한국투자증권에 연결했어요');
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : '연결에 실패했어요.');
    } finally {
      setBusy(null);
    }
  };

  const fetchFills = async () => {
    setErr(null);
    if (!start || !end || start > end) return setErr('조회 기간을 확인해 주세요.');
    setBusy('fetch');
    try {
      let token = k.token;
      if (!tokenValid(k)) {
        const r = await kisToken({ env: k.env, appkey: k.appkey, appsecret: k.appsecret });
        token = r.token;
        update({ token: r.token, tokenExpiresAt: r.expiresAt });
      }
      const r = await kisFills({ env: k.env, appkey: k.appkey, appsecret: k.appsecret, token: token!, account: k.account, start, end });
      setFills(r.fills);
      setTruncated(r.truncated);
      update({ rates: { buy: rates.buy ?? 0, sell: rates.sell ?? 0, sellTax: rates.sellTax ?? 0 } });
    } catch (e) {
      if (e instanceof ApiError && e.code === 'TOKEN') update({ token: undefined, tokenExpiresAt: undefined });
      setErr(e instanceof ApiError ? e.message : '체결내역을 가져오지 못했어요.');
    } finally {
      setBusy(null);
    }
  };

  const doImport = () => {
    if (!plan) return;
    const e = apply((d) => applyImport(d, plan));
    if (e) return setErr(e);
    update({ lastImportedAt: new Date().toISOString(), rates: { buy: rates.buy!, sell: rates.sell!, sellTax: rates.sellTax! } });
    showToast(`거래 ${plan.importable}건을 등록했어요`);
    setFills(null);
    refreshQuotes();
    onDone();
  };

  const connected = !!k.appkey && !editing;
  const hadSaved = editing && !!loadKis().token;

  return (
    <section>
      <div className="eyebrow">CONNECT</div>
      <h1 className="heading">증권사 연동</h1>

      <div className="card">
        <div className="row-between">
          <h2 className="section-title">한국투자증권</h2>
          <span className={'pill' + (connected && tokenValid(k) ? ' pill-ok' : '')}>{connected ? (tokenValid(k) ? '연결됨' : '저장됨') : '미연결'}</span>
        </div>

        {connected ? (
          <>
            <dl className="kv readonly">
              <dt>구분</dt>
              <dd>{k.env === 'real' ? '실전투자' : '모의투자'}</dd>
              <dt>계좌</dt>
              <dd>{maskAccount(k.account)}</dd>
              <dt>보관 위치</dt>
              <dd>{k.remember ? '이 기기' : '이 탭(닫으면 삭제)'}</dd>
            </dl>
            <div className="btn-row">
              <button className="btn secondary" onClick={() => setEditing(true)}>
                연결 정보 수정
              </button>
              <button className="btn secondary danger-text" onClick={() => setAskClear(true)}>
                연결 정보 삭제
              </button>
            </div>
          </>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              connect();
            }}
          >
            <p className="muted small">
              KIS Developers(apiportal.koreainvestment.com)에서 발급받은 앱키로 체결내역을 <b>조회만</b> 합니다. 주문 기능은 쓰지 않아요.
            </p>
            <div className="segment" role="radiogroup" aria-label="계좌 구분">
              {(['real', 'demo'] as const).map((v) => (
                <button key={v} type="button" role="radio" aria-checked={k.env === v} className={k.env === v ? 'on' : ''} onClick={() => update({ env: v, token: undefined })}>
                  {v === 'real' ? '실전투자' : '모의투자'}
                </button>
              ))}
            </div>
            <Field label="앱키 (App Key)" required value={k.appkey} onChange={(v) => update({ appkey: v, token: undefined })} error={touched ? credErr.appkey : null} />
            <Field label="앱시크릿 (App Secret)" required type="password" value={k.appsecret} onChange={(v) => update({ appsecret: v, token: undefined })} error={touched ? credErr.appsecret : null} />
            <Field
              label="계좌번호"
              required
              numeric
              noCommas
              value={k.account}
              onChange={(v) => update({ account: v.replace(/[^\d-]/g, '') })}
              placeholder="12345678-01"
              error={touched ? credErr.account : null}
              hint="종합계좌 8자리 + 상품코드 2자리"
            />
            <label className="check">
              <input type="checkbox" checked={k.remember} onChange={(e) => update({ remember: e.target.checked })} />
              <span>이 기기에 기억하기 (끄면 탭을 닫을 때 지워져요)</span>
            </label>
            <p className="note">연결 정보는 우리 서버에 저장하지 않고 이 기기에만 보관해요. 공용 PC에서는 기억하기를 꺼 주세요.</p>
            <div className="btn-row">
              {hadSaved && (
                <button type="button" className="btn secondary" onClick={() => setEditing(false)}>
                  취소
                </button>
              )}
              <button type="submit" className="btn primary" disabled={busy === 'connect'}>
                {busy === 'connect' ? '연결 중…' : '연결하기'}
              </button>
            </div>
          </form>
        )}
        {err && !connected && (
          <p className="form-error" role="alert">
            {err}
          </p>
        )}
      </div>

      {connected && (
        <div className="card">
          <h2 className="section-title">체결내역 가져오기</h2>
          <div className="grid2">
            <Field label="시작일" type="date" value={start} onChange={setStart} />
            <Field label="종료일" type="date" value={end} onChange={setEnd} />
          </div>
          <p className="field-hint tight">처음 산 날짜부터 넣어야 평단이 정확해요. 기간이 길면 1분 가까이 걸릴 수 있어요.</p>
          <h3 className="sub-title">수수료 추정</h3>
          <p className="muted small">체결내역에는 수수료가 없어 체결금액 × 비율로 추정해요. 내 계좌 수수료율을 넣어 주세요.</p>
          <div className="grid3">
            <Field label="매수 수수료" numeric suffix="%" value={rateBuy} onChange={setRateBuy} error={rateErr(rates.buy)} />
            <Field label="매도 수수료" numeric suffix="%" value={rateSell} onChange={setRateSell} error={rateErr(rates.sell)} />
            <Field label="매도 세금" numeric suffix="%" value={rateTax} onChange={setRateTax} error={rateErr(rates.sellTax)} />
          </div>
          <button className="btn primary" onClick={fetchFills} disabled={busy === 'fetch' || !ratesOk}>
            {busy === 'fetch' ? '가져오는 중…' : '체결내역 가져오기'}
          </button>
          {err && !fills && (
            <p className="form-error" role="alert">
              {err}
            </p>
          )}
        </div>
      )}

      {fills && plan && (
        <div className="card" aria-live="polite">
          <h2 className="section-title">가져온 결과 확인</h2>
          {fills.length === 0 ? (
            <p className="muted">이 기간에 체결된 국내주식 거래가 없어요.</p>
          ) : (
            <>
              <div className="summary mini">
                <div className="metric">
                  <small>가져온 체결</small>
                  <strong>{plan.totalFills}건</strong>
                </div>
                <div className="metric">
                  <small>새로 등록</small>
                  <strong>{plan.importable}건</strong>
                </div>
                <div className="metric">
                  <small>이미 등록됨</small>
                  <strong>{plan.duplicates}건</strong>
                </div>
                <div className="metric">
                  <small>확인 필요</small>
                  <strong className={plan.blocked ? 'negative' : ''}>{plan.blocked}건</strong>
                </div>
              </div>
              {truncated && <p className="form-error">체결이 너무 많아 일부만 가져왔어요. 기간을 나눠 다시 가져와 주세요.</p>}
              <ul className="import-list">
                {plan.stocks.map((s) => {
                  const buys = s.trades.filter((t) => t.side === 'BUY');
                  const sells = s.trades.filter((t) => t.side === 'SELL');
                  return (
                    <li key={s.code} className={s.error ? 'has-error' : ''}>
                      <div className="row-between">
                        <span className="ticker">
                          <span className="ticker-name">{s.name}</span>
                          <span className="code">{s.code}</span>
                        </span>
                        <span className="tag-soft">{s.isNew ? '새 종목' : '기존 종목'}</span>
                      </div>
                      <p className="detail">
                        매수 {buys.length}건 {qty(buys.reduce((n, t) => n + t.quantity, 0))} · 매도 {sells.length}건 {qty(sells.reduce((n, t) => n + t.quantity, 0))}
                        {s.duplicates > 0 && ` · 중복 ${s.duplicates}건 제외`} · 추정 수수료 {won(s.trades.reduce((n, t) => n + t.fee, 0))}
                      </p>
                      {s.error && <p className="field-error">{s.error}</p>}
                    </li>
                  );
                })}
              </ul>
              {err && (
                <p className="form-error" role="alert">
                  {err}
                </p>
              )}
              <button className="btn primary" onClick={doImport} disabled={plan.importable === 0}>
                {plan.importable ? `거래 ${plan.importable}건 등록하기` : '새로 등록할 거래가 없어요'}
              </button>
              <p className="note">등록 전에 보유 수량·매도 순서를 검사해요. ‘확인 필요’ 종목은 등록하지 않아요. 등록한 거래는 종목 화면에서 수정할 수 있어요.</p>
            </>
          )}
        </div>
      )}

      <p className="note">키움·토스·기타 증권사 거래는 종목 화면에서 직접 입력해 주세요. 해외주식은 아직 가져오지 않아요.</p>

      {askClear && (
        <Confirm
          title="연결 정보 삭제"
          message="이 기기에 저장된 앱키·앱시크릿·계좌번호를 지울까요? 이미 등록한 거래는 그대로 남아요."
          confirmLabel="삭제"
          danger
          onConfirm={() => {
            clearKis();
            setK(defaultKis());
            setFills(null);
            setEditing(true);
            setAskClear(false);
            showToast('연결 정보를 지웠어요');
          }}
          onClose={() => setAskClear(false)}
        />
      )}
    </section>
  );
}
