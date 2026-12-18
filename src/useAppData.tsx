import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { fetchQuotes, type Quote } from './api';
import { OversellError } from './core/calc';
import { qty } from './core/format';
import { applyQuotes, loadData, saveData, todayLocal } from './core/store';
import type { AppData } from './core/types';

interface Store {
  data: AppData;
  loadError?: string;
  /** 변경 함수를 실행·저장한다. 실패 시 사용자에게 보여줄 오류 문구를 반환. */
  apply: (fn: (d: AppData) => AppData) => string | null;
  replaceAll: (d: AppData) => string | null;
  toast: string | null;
  showToast: (msg: string) => void;
  /** 종목코드가 있는 종목의 전일 종가를 불러온다. force=false면 직접 입력한 현재가는 건드리지 않는다. */
  refreshQuotes: (opts?: { stockIds?: string[]; force?: boolean }) => Promise<string>;
  quotesLoading: boolean;
}

const QUOTE_CHECK_KEY = 'stock-average-price-calculator:quotes-checked';

const Ctx = createContext<Store | null>(null);

export function errorMessage(e: unknown): string {
  if (e instanceof OversellError) return `보유 수량(${qty(e.available)})보다 많이 매도하게 됩니다. 날짜나 수량을 확인해 주세요.`;
  if (e instanceof Error) return e.message;
  return '알 수 없는 오류가 발생했습니다.';
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [initial] = useState(() => loadData());
  const [data, setData] = useState<AppData>(initial.data);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((t) => (t === msg ? null : t)), 2200);
  }, []);

  const dataRef = useRef(data);
  const commit = useCallback((next: AppData) => {
    try {
      saveData(next);
      dataRef.current = next;
      setData(next);
      return null;
    } catch (e) {
      return errorMessage(e);
    }
  }, []);

  const apply = useCallback(
    (fn: (d: AppData) => AppData) => {
      try {
        return commit(fn(dataRef.current));
      } catch (e) {
        return errorMessage(e);
      }
    },
    [commit],
  );

  const [quotesLoading, setQuotesLoading] = useState(false);

  const refreshQuotes = useCallback(
    async (opts: { stockIds?: string[]; force?: boolean } = {}) => {
      const targets = dataRef.current.stocks.filter(
        (s) => s.code && /^[0-9A-Z]{6}$/.test(s.code) && (!opts.stockIds || opts.stockIds.includes(s.id)) && (opts.force || s.priceSource !== 'MANUAL'),
      );
      if (!targets.length) return '종목코드가 있는 종목이 없어요.';
      setQuotesLoading(true);
      try {
        const codes = [...new Set(targets.map((s) => s.code!))];
        const quotes: Quote[] = [];
        const missing: string[] = [];
        for (let i = 0; i < codes.length; i += 30) {
          const r = await fetchQuotes(codes.slice(i, i + 30));
          quotes.push(...r.quotes);
          missing.push(...r.missing);
        }
        // 대상 종목에만 반영 (같은 코드라도 직접 입력한 다른 종목은 그대로)
        const allowed = new Set(targets.map((s) => s.id));
        const cur = dataRef.current;
        const updated = applyQuotes(cur, quotes);
        const err = commit({ ...updated, stocks: updated.stocks.map((s, i) => (allowed.has(s.id) ? s : cur.stocks[i])) });
        try {
          localStorage.setItem(QUOTE_CHECK_KEY, todayLocal());
        } catch {
          /* noop */
        }
        if (err) return err;
        const base = quotes[0]?.baseDate;
        return quotes.length
          ? `${quotes.length}개 종목 현재가를 불러왔어요${base ? ` (${base} 종가)` : ''}${missing.length ? ` · ${missing.length}개는 시세 없음` : ''}`
          : '불러올 수 있는 시세가 없어요.';
      } catch (e) {
        return errorMessage(e);
      } finally {
        setQuotesLoading(false);
      }
    },
    [commit],
  );

  // 하루 한 번 자동으로 전일 종가를 채운다 (직접 입력한 현재가는 유지)
  useEffect(() => {
    let checked: string | null = null;
    try {
      checked = localStorage.getItem(QUOTE_CHECK_KEY);
    } catch {
      return;
    }
    if (checked === todayLocal()) return;
    if (!dataRef.current.stocks.some((s) => s.code && s.priceSource !== 'MANUAL')) return;
    refreshQuotes().then((msg) => {
      if (msg.includes('불러왔어요')) showToast(msg);
    });
  }, [refreshQuotes, showToast]);

  return (
    <Ctx.Provider value={{ data, loadError: initial.error, apply, replaceAll: commit, toast, showToast, refreshQuotes, quotesLoading }}>{children}</Ctx.Provider>
  );
}

export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error('StoreProvider 없음');
  return s;
}
