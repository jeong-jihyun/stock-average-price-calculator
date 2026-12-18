// 공공데이터포털 금융위원회 API (KRX 상장종목정보 · 주식시세정보 · 증권상품(ETF)시세정보)
// 데이터는 일 1회 갱신되며 기준일자 다음 영업일 오후에 반영된다 (실시간 아님).
import { fetchWithTimeout, kstDate, toNum } from './http.js';

const BASE = 'https://apis.data.go.kr/1160100';

// 2025~2026년 서비스 주소가 버전 접미사(_V2, _V3) 형식으로 바뀌었다. 후보를 순서대로 시도하고 성공한 주소를 기억한다.
const CANDIDATES: Record<string, string[]> = {
  listed: [
    'GetKrxListedInfoService_V3/getItemInfo_V3',
    'GetKrxListedInfoService_V3/getItemInfo',
    'GetKrxListedInfoService_V2/getItemInfo_V2',
    'service/GetKrxListedInfoService/getItemInfo',
  ],
  stock: [
    'GetStockSecuritiesInfoService_V2/getStockPriceInfo_V2',
    'GetStockSecuritiesInfoService_V2/getStockPriceInfo',
    'service/GetStockSecuritiesInfoService/getStockPriceInfo',
  ],
  etf: [
    'GetSecuritiesProductInfoService_V2/getETFPriceInfo_V2',
    'GetSecuritiesProductInfoService_V2/getETFPriceInfo',
    'service/GetSecuritiesProductInfoService/getETFPriceInfo',
  ],
};
const working: Record<string, string> = {};

class NoService extends Error {}

export class DataGoError extends Error {}

function serviceKey(): string {
  const raw = process.env.DATA_GO_KR_KEY?.trim();
  if (!raw) throw new DataGoError('공공데이터 인증키가 아직 설정되지 않았습니다.');
  // 인코딩된 키를 넣은 경우 한 번 풀어서 이중 인코딩을 막는다
  try {
    return raw.includes('%') ? decodeURIComponent(raw) : raw;
  } catch {
    return raw;
  }
}

interface Item {
  basDt: string;
  srtnCd: string;
  itmsNm: string;
  mrktCtg?: string;
  clpr?: string;
}

async function call(service: keyof typeof CANDIDATES, params: Record<string, string>): Promise<Item[]> {
  const list = working[service] ? [working[service]] : CANDIDATES[service];
  for (const path of list) {
    try {
      const items = await callPath(path, params);
      working[service] = path;
      return items;
    } catch (e) {
      if (!(e instanceof NoService)) throw e;
    }
  }
  throw new DataGoError('공공데이터 서비스 주소를 찾지 못했습니다. 관리자에게 알려 주세요.');
}

async function callPath(path: string, params: Record<string, string>): Promise<Item[]> {
  const q = new URLSearchParams({ serviceKey: serviceKey(), resultType: 'json', pageNo: '1', ...params });
  const res = await fetchWithTimeout(`${BASE}/${path}?${q}`);
  const text = await res.text();
  if (/NO_OPENAPI_SERVICE_ERROR/.test(text)) throw new NoService(path);
  if (!res.ok || text.trim().startsWith('<')) {
    const key = serviceKey();
    console.error('[data.go.kr]', path, res.status, text.slice(0, 300).split(key).join('***').split(encodeURIComponent(key)).join('***'));
    if (/SERVICE_KEY|SERVICE KEY|Unauthorized|등록되지 않은|NOT_REGISTERED|Forbidden|ACCESS_DENIED/i.test(text) || res.status === 401 || res.status === 403)
      throw new DataGoError(`공공데이터 인증키가 올바르지 않거나 활용신청이 안 되어 있습니다. (${path.split('/')[0].replace(/^service$/, path.split('/')[1])})`);
    throw new DataGoError('공공데이터 서버 응답이 올바르지 않습니다. 잠시 후 다시 시도해 주세요.');
  }
  const body = JSON.parse(text)?.response?.body;
  const item = body?.items?.item;
  if (!item) return [];
  return Array.isArray(item) ? item : [item];
}

export const cleanCode = (c: string) => c.replace(/^A/, '').trim();

/** 종목명(일부) 또는 종목코드로 상장 종목 검색 — 최근 기준일 1건씩 */
export async function searchListed(query: string): Promise<{ code: string; name: string; market: string }[]> {
  const isCode = /^\d{6}$/.test(query);
  const items = await call('listed', {
    numOfRows: '200',
    beginBasDt: kstDate(-10),
    ...(isCode ? { likeSrtnCd: query } : { likeItmsNm: query }),
  });
  const latest = new Map<string, Item>();
  for (const it of items) {
    const code = cleanCode(it.srtnCd);
    const prev = latest.get(code);
    if (!prev || it.basDt > prev.basDt) latest.set(code, it);
  }
  const q = query.toLowerCase();
  return [...latest.values()]
    .map((it) => ({ code: cleanCode(it.srtnCd), name: it.itmsNm, market: it.mrktCtg ?? '' }))
    .sort((a, b) => {
      // 정확히 일치 → 앞부분 일치 → 짧은 이름 순
      const score = (n: string) => (n.toLowerCase() === q ? 0 : n.toLowerCase().startsWith(q) ? 1 : 2);
      return score(a.name) - score(b.name) || a.name.length - b.name.length;
    })
    .slice(0, 20);
}

export interface Quote {
  code: string;
  name: string;
  close: number;
  baseDate: string; // YYYY-MM-DD
}

async function latestClose(service: 'stock' | 'etf', code: string): Promise<Quote | null> {
  const items = await call(service, { numOfRows: '20', beginBasDt: kstDate(-14), likeSrtnCd: code });
  const exact = items.filter((it) => cleanCode(it.srtnCd) === code && toNum(it.clpr) > 0);
  if (!exact.length) return null;
  const it = exact.reduce((a, b) => (b.basDt > a.basDt ? b : a));
  return { code, name: it.itmsNm, close: toNum(it.clpr), baseDate: `${it.basDt.slice(0, 4)}-${it.basDt.slice(4, 6)}-${it.basDt.slice(6, 8)}` };
}

/** 주식 → 없으면 ETF 순으로 가장 최근 종가 */
export async function getQuote(code: string): Promise<Quote | null> {
  return (await latestClose('stock', code)) ?? (await latestClose('etf', code).catch(() => null));
}
