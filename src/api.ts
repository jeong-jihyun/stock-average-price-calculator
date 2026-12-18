// 서버 함수 호출. 실패 시 사용자에게 보여줄 문구로 Error를 던진다.
import type { Fill } from './core/importer';

export class ApiError extends Error {
  constructor(message: string, public code?: string, public status?: number) {
    super(message);
  }
}

async function call<T>(url: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, init);
  } catch {
    throw new ApiError('인터넷 연결을 확인해 주세요.');
  }
  const body = await res.json().catch(() => null);
  if (!res.ok || !body) throw new ApiError(body?.error ?? '서버 응답이 올바르지 않습니다. 잠시 후 다시 시도해 주세요.', body?.code, res.status);
  return body as T;
}

export interface ListedStock {
  code: string;
  name: string;
  market: string;
}

export function searchStocks(q: string, signal?: AbortSignal) {
  return call<{ items: ListedStock[] }>(`/api/stocks/search?q=${encodeURIComponent(q)}`, { signal }).then((r) => r.items);
}

export interface Quote {
  code: string;
  name: string;
  close: number;
  baseDate: string;
}

export function fetchQuotes(codes: string[]) {
  return call<{ quotes: Quote[]; missing: string[] }>(`/api/stocks/quotes?codes=${codes.map(encodeURIComponent).join(',')}`);
}

const post = (body: unknown): RequestInit => ({ method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

export interface KisCreds {
  env: 'real' | 'demo';
  appkey: string;
  appsecret: string;
}

export function kisToken(c: KisCreds) {
  return call<{ token: string; expiresAt: string }>('/api/kis/token', post(c));
}

export function kisFills(c: KisCreds & { token: string; account: string; start: string; end: string }) {
  return call<{ fills: Fill[]; truncated: boolean }>('/api/kis/fills', post(c));
}
