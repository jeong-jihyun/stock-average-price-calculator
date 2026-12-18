// 한국투자증권 연결 정보 — 서버가 아니라 이 기기에만 보관한다.
// '이 기기에 기억하기'를 끄면 브라우저 탭을 닫을 때 지워지는 sessionStorage에만 둔다.
import type { FeeRates } from './core/importer';

const KEY = 'stock-average-price-calculator:kis:v1';

export interface KisSettings {
  env: 'real' | 'demo';
  appkey: string;
  appsecret: string;
  account: string;
  remember: boolean;
  token?: string;
  tokenExpiresAt?: string;
  rates: FeeRates;
  lastImportedAt?: string;
}

export const defaultKis = (): KisSettings => ({
  env: 'real',
  appkey: '',
  appsecret: '',
  account: '',
  remember: true,
  rates: { buy: 0.015, sell: 0.015, sellTax: 0 },
});

function read(s: Storage): KisSettings | null {
  try {
    const t = s.getItem(KEY);
    return t ? { ...defaultKis(), ...JSON.parse(t) } : null;
  } catch {
    return null;
  }
}

export function loadKis(): KisSettings {
  return read(localStorage) ?? read(sessionStorage) ?? defaultKis();
}

export function saveKis(k: KisSettings): void {
  try {
    const text = JSON.stringify(k);
    if (k.remember) {
      localStorage.setItem(KEY, text);
      sessionStorage.removeItem(KEY);
    } else {
      sessionStorage.setItem(KEY, text);
      localStorage.removeItem(KEY);
    }
  } catch {
    /* 저장 불가 환경은 이번 화면에서만 사용 */
  }
}

export function clearKis(): void {
  try {
    localStorage.removeItem(KEY);
    sessionStorage.removeItem(KEY);
  } catch {
    /* noop */
  }
}

export const tokenValid = (k: KisSettings) => !!k.token && !!k.tokenExpiresAt && new Date(k.tokenExpiresAt).getTime() - Date.now() > 5 * 60_000;

export const maskAccount = (a: string) => a.replace(/^(\d{2})\d{4}(\d{2})/, '$1****$2');
