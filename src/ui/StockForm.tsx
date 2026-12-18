import { useEffect, useState } from 'react';
import { searchStocks, type ListedStock } from '../api';
import { addStockWithHolding, updateStock } from '../core/store';
import type { Stock } from '../core/types';
import { useStore } from '../useAppData';
import { Field, Modal, parseNum } from './common';

export function StockForm({
  stock,
  onClose,
  onSaved,
  initialHolding,
}: {
  stock?: Stock;
  onClose: () => void;
  onSaved?: (id: string) => void;
  initialHolding?: { quantity: number; average: number };
}) {
  const { data, apply, showToast, refreshQuotes } = useStore();
  const [name, setName] = useState(stock?.name ?? '');
  const [code, setCode] = useState(stock?.code ?? '');
  const [memo, setMemo] = useState(stock?.memo ?? '');
  const [touched, setTouched] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [hQty, setHQty] = useState(initialHolding ? String(initialHolding.quantity) : '');
  const [hAvg, setHAvg] = useState(initialHolding ? String(initialHolding.average) : '');
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<ListedStock[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchErr, setSearchErr] = useState<string | null>(null);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 1) {
      setResults([]);
      setSearchErr(null);
      return;
    }
    const ctrl = new AbortController();
    const t = window.setTimeout(() => {
      setSearching(true);
      searchStocks(q, ctrl.signal)
        .then((items) => {
          setResults(items);
          setSearchErr(items.length ? null : '검색 결과가 없어요. 아래에 직접 입력해도 됩니다.');
        })
        .catch((e) => !ctrl.signal.aborted && setSearchErr(e.message))
        .finally(() => !ctrl.signal.aborted && setSearching(false));
    }, 300);
    return () => {
      ctrl.abort();
      window.clearTimeout(t);
    };
  }, [query]);

  const pick = (it: ListedStock) => {
    setName(it.name);
    setCode(it.code);
    setQuery('');
    setResults([]);
  };

  const nameErr = !name.trim() ? '종목명을 입력해 주세요.' : null;
  const hq = parseNum(hQty);
  const ha = parseNum(hAvg);
  const holdingTouched = hQty.trim() !== '' || hAvg.trim() !== '';
  const holdingErr = {
    qty: holdingTouched && !(hq != null && hq > 0) ? '0보다 큰 수량을 입력해 주세요.' : null,
    avg: holdingTouched && !(ha != null && ha > 0) ? '0보다 큰 평단을 입력해 주세요.' : null,
  };
  const dup = data.stocks.some((s) => s.id !== stock?.id && s.name.trim() === name.trim());

  const submit = () => {
    setTouched(true);
    if (nameErr || holdingErr.qty || holdingErr.avg) return;
    let newId = stock?.id ?? '';
    const e = apply((d) => {
      if (stock) return updateStock(d, stock.id, { name, code, memo });
      const r = addStockWithHolding(d, { name, code, memo }, holdingTouched ? { quantity: hq!, average: ha! } : undefined);
      newId = r.stock.id;
      return r.data;
    });
    if (e) return setErr(e);
    showToast(stock ? '종목을 수정했어요' : '종목을 추가했어요');
    onClose();
    onSaved?.(newId);
    if (code.trim() && newId) refreshQuotes({ stockIds: [newId] });
  };

  return (
    <Modal
      title={stock ? '종목 수정' : '종목 추가'}
      onClose={onClose}
      footer={
        <>
          <button className="btn secondary" onClick={onClose}>
            취소
          </button>
          <button className="btn primary" onClick={submit}>
            {stock ? '수정' : '추가'}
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
        {!stock && (
          <div className="field">
            <label htmlFor="stock-search-input">종목 검색</label>
            <input
              id="stock-search-input"
              className="search-input"
              type="search"
              autoComplete="off"
              placeholder="종목명 또는 6자리 코드 (예: 삼성전자)"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-describedby="stock-search-msg"
            />
            <p id="stock-search-msg" className="field-hint" aria-live="polite">
              {searching ? '검색 중…' : searchErr ?? '고르면 종목명·코드가 자동으로 채워져요. (상장 종목 기준)'}
            </p>
            {results.length > 0 && (
              <ul className="search-results" role="listbox" aria-label="검색 결과">
                {results.map((it) => (
                  <li key={it.code}>
                    <button type="button" role="option" aria-selected={code === it.code} onClick={() => pick(it)}>
                      <span className="ticker-name">{it.name}</span>
                      <span className="code">
                        {it.code}
                        {it.market && ` · ${it.market}`}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        <Field
          label="종목명"
          required
          value={name}
          onChange={setName}
          maxLength={40}
          placeholder="예: 예시전자"
          error={touched ? nameErr : null}
          hint={dup ? '같은 이름의 종목이 이미 있어요. 계좌별로 나눠 관리한다면 그대로 추가해도 됩니다.' : undefined}
        />
        <Field label="종목코드 (선택)" value={code} onChange={setCode} maxLength={20} placeholder="예: 005930" hint="코드가 있으면 현재가(전일 종가)를 자동으로 채워요." />
        {!stock && (
          <div className="holding-box">
            <strong>지금 보유 중이라면 (선택)</strong>
            <p className="muted small">증권사 앱에 나온 보유 수량과 평균단가만 넣으면 돼요. 과거 거래를 다 넣지 않아도 됩니다.</p>
            <div className="grid2">
              <Field label="보유 수량" numeric suffix="주" value={hQty} onChange={setHQty} error={touched ? holdingErr.qty : null} placeholder="0" />
              <Field label="평균단가" numeric suffix="원" value={hAvg} onChange={setHAvg} error={touched ? holdingErr.avg : null} placeholder="0" />
            </div>
          </div>
        )}
        <Field label="메모 (선택)" value={memo} onChange={setMemo} maxLength={100} placeholder="예: 연금계좌" />
        {err && <p className="form-error" role="alert">{err}</p>}
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}
