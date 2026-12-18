import { useMemo, useRef, useState } from 'react';
import { backupFileName, parseBackup, toBackupJSON, toCSV, type ParsedBackup } from '../core/exporter';
import { emptyData, todayLocal } from '../core/store';
import { useStore } from '../useAppData';
import { Confirm, Modal } from './common';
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

function download(name: string, text: string, type: string) {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function DataScreen() {
  const { data, replaceAll, showToast } = useStore();
  const checks = useMemo(runChecks, []);
  const passed = checks.filter((c) => c.expected === c.actual).length;
  const fileRef = useRef<HTMLInputElement>(null);
  const [parsed, setParsed] = useState<ParsedBackup | null>(null);
  const [fileName, setFileName] = useState('');
  const [confirmRestore, setConfirmRestore] = useState(false);
  const [resetStep, setResetStep] = useState<0 | 1 | 2>(0);
  const [resetText, setResetText] = useState('');
  const [err, setErr] = useState<string | null>(null);

  const empty = data.stocks.length === 0 && data.trades.length === 0;
  const lastSaved = data.updatedAt ? new Date(data.updatedAt).toLocaleString('ko-KR', { dateStyle: 'medium', timeStyle: 'short' }) : '-';

  const onFile = async (f: File | undefined) => {
    setErr(null);
    if (!f) return;
    if (f.size > 20 * 1024 * 1024) return setParsed({ ok: false, errors: ['파일이 너무 큽니다 (20MB 이하).'] });
    setFileName(f.name);
    setParsed(parseBackup(await f.text()));
    if (fileRef.current) fileRef.current.value = '';
  };

  const restore = () => {
    if (!parsed?.ok) return;
    const e = replaceAll({ ...parsed.data, updatedAt: new Date().toISOString() });
    setConfirmRestore(false);
    if (e) return setErr(e);
    setParsed(null);
    showToast(`복원했어요 (종목 ${parsed.stockCount}개 · 거래 ${parsed.tradeCount}건)`);
  };

  const reset = () => {
    const e = replaceAll(emptyData());
    setResetStep(0);
    setResetText('');
    if (e) return setErr(e);
    showToast('모든 기록을 지웠어요');
  };

  return (
    <section>
      <div className="eyebrow">DATA &amp; RULES</div>
      <h1 className="heading">기록 관리</h1>

      <div className="card summary">
        <div className="metric">
          <small>종목</small>
          <strong>{data.stocks.length}개</strong>
        </div>
        <div className="metric">
          <small>거래</small>
          <strong>{data.trades.length}건</strong>
        </div>
        <div className="metric wide">
          <small>마지막 저장</small>
          <strong className="small-strong">{lastSaved}</strong>
          <span className="metric-hint">이 기기 브라우저에 저장돼요</span>
        </div>
      </div>

      <div className="card">
        <h2 className="section-title">내보내기 · 백업</h2>
        <div className="action-list">
          <div className="action-item">
            <div>
              <strong>거래내역 CSV</strong>
              <p className="muted small">엑셀에서 열 수 있어요. 실현손익·거래 후 평단 포함.</p>
            </div>
            <button className="btn secondary" disabled={!data.trades.length} onClick={() => download(backupFileName('csv', todayLocal()), toCSV(data), 'text/csv;charset=utf-8')}>
              CSV 받기
            </button>
          </div>
          <div className="action-item">
            <div>
              <strong>전체 백업 (JSON)</strong>
              <p className="muted small">다른 기기로 옮기거나 복원할 때 써요.</p>
            </div>
            <button
              className="btn primary"
              disabled={empty}
              onClick={() => {
                download(backupFileName('json', todayLocal()), toBackupJSON(data), 'application/json');
                showToast('백업 파일을 저장했어요');
              }}
            >
              백업 받기
            </button>
          </div>
        </div>
        <p className="note">한투 연결 정보(앱키 등)는 보안을 위해 백업에 넣지 않아요.</p>
      </div>

      <div className="card">
        <h2 className="section-title">백업 복원</h2>
        <p className="muted small">백업 파일을 고르면 먼저 내용을 검사하고 건수를 보여 드려요. 복원하면 지금 기록은 백업 내용으로 바뀌어요.</p>
        <input ref={fileRef} type="file" accept=".json,application/json" className="sr-only" id="restore-file" onChange={(e) => onFile(e.target.files?.[0])} />
        <label htmlFor="restore-file" className="btn secondary file-btn">
          백업 파일 선택
        </label>
        {parsed && (
          <div className={'restore-preview' + (parsed.ok ? '' : ' bad')} role="status">
            <small>{fileName}</small>
            {parsed.ok ? (
              <>
                <dl className="kv">
                  <dt>백업 시각</dt>
                  <dd>{parsed.exportedAt ? new Date(parsed.exportedAt).toLocaleString('ko-KR', { dateStyle: 'medium', timeStyle: 'short' }) : '알 수 없음'}</dd>
                  <dt>백업 내용</dt>
                  <dd>
                    종목 {parsed.stockCount}개 · 거래 {parsed.tradeCount}건
                  </dd>
                  <dt>지금 기록</dt>
                  <dd>
                    종목 {data.stocks.length}개 · 거래 {data.trades.length}건
                  </dd>
                </dl>
                <div className="btn-row">
                  <button className="btn secondary" onClick={() => setParsed(null)}>
                    취소
                  </button>
                  <button className="btn primary" onClick={() => setConfirmRestore(true)}>
                    복원하기
                  </button>
                </div>
              </>
            ) : (
              <>
                <strong className="negative">복원할 수 없는 파일이에요</strong>
                <ul className="err-list">
                  {parsed.errors.map((e) => (
                    <li key={e}>{e}</li>
                  ))}
                </ul>
              </>
            )}
          </div>
        )}
        {err && (
          <p className="form-error" role="alert">
            {err}
          </p>
        )}
      </div>

      <div className="card">
        <h2 className="section-title">계산 기준 · 이동평균법</h2>
        <Rule title="매수" formula="매수금액 + 매수 수수료" desc="수수료를 취득원가에 포함합니다." />
        <Rule title="매도" formula="매도대금 − 매도 수수료 − 배분 취득원가" desc="현재 평단으로 원가를 배분합니다. 매도 후 남은 주식의 평단은 그대로입니다." />
        <Rule title="평가손익" formula="현재가 × 보유수량 − 잔여 취득원가" desc="현재가는 공공데이터 전일 종가 또는 직접 입력값이며, 없으면 계산하지 않습니다." last />
      </div>

      <details className="card engine">
        <summary>
          <span className="section-title">계산 엔진 점검</span>
          <span className={'badge ' + (passed === checks.length ? 'ok' : 'fail')}>
            {passed === checks.length && <Icon name="check" size={14} />}
            {passed}/{checks.length} 통과
          </span>
        </summary>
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
      </details>

      <div className="card danger-zone">
        <h2 className="section-title">초기화</h2>
        <p className="muted small">이 기기의 종목·거래 기록을 모두 지워요. 되돌릴 수 없으니 먼저 백업을 받아 두세요.</p>
        <button className="btn danger-outline" disabled={empty} onClick={() => setResetStep(1)}>
          모든 기록 지우기
        </button>
      </div>

      {confirmRestore && parsed?.ok && (
        <Confirm
          title="백업으로 덮어쓰기"
          message={`지금 기록(종목 ${data.stocks.length}개 · 거래 ${data.trades.length}건)이 백업 내용(종목 ${parsed.stockCount}개 · 거래 ${parsed.tradeCount}건)으로 바뀌어요. 지금 기록이 필요하면 먼저 백업을 받아 두세요.`}
          confirmLabel="덮어쓰기"
          danger
          onConfirm={restore}
          onClose={() => setConfirmRestore(false)}
        />
      )}
      {resetStep === 1 && (
        <Confirm
          title="모든 기록 지우기 (1/2)"
          message={`종목 ${data.stocks.length}개와 거래 ${data.trades.length}건이 모두 지워져요. 백업을 받아 두셨나요?`}
          confirmLabel="계속"
          danger
          onConfirm={() => setResetStep(2)}
          onClose={() => setResetStep(0)}
        />
      )}
      {resetStep === 2 && (
        <Modal
          title="모든 기록 지우기 (2/2)"
          onClose={() => {
            setResetStep(0);
            setResetText('');
          }}
          footer={
            <>
              <button
                className="btn secondary"
                onClick={() => {
                  setResetStep(0);
                  setResetText('');
                }}
              >
                취소
              </button>
              <button className="btn danger" disabled={resetText.trim() !== '초기화'} onClick={reset}>
                지우기
              </button>
            </>
          }
        >
          <p className="confirm-msg">
            확인을 위해 아래 칸에 <b>초기화</b>라고 입력해 주세요.
          </p>
          <div className="field">
            <label htmlFor="reset-confirm" className="sr-only">
              확인 문구
            </label>
            <input id="reset-confirm" className="search-input" value={resetText} onChange={(e) => setResetText(e.target.value)} placeholder="초기화" autoComplete="off" />
          </div>
        </Modal>
      )}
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
