import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import { OversellError } from './core/calc';
import { qty } from './core/format';
import { loadData, saveData } from './core/store';
import type { AppData } from './core/types';

interface Store {
  data: AppData;
  loadError?: string;
  /** 변경 함수를 실행·저장한다. 실패 시 사용자에게 보여줄 오류 문구를 반환. */
  apply: (fn: (d: AppData) => AppData) => string | null;
  replaceAll: (d: AppData) => string | null;
  toast: string | null;
  showToast: (msg: string) => void;
}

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

  const commit = useCallback((next: AppData) => {
    try {
      saveData(next);
      setData(next);
      return null;
    } catch (e) {
      return errorMessage(e);
    }
  }, []);

  const apply = useCallback(
    (fn: (d: AppData) => AppData) => {
      try {
        return commit(fn(data));
      } catch (e) {
        return errorMessage(e);
      }
    },
    [data, commit],
  );

  return <Ctx.Provider value={{ data, loadError: initial.error, apply, replaceAll: commit, toast, showToast }}>{children}</Ctx.Provider>;
}

export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error('StoreProvider 없음');
  return s;
}
