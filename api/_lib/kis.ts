// 한국투자증권 Open API 중계 — 조회 전용(토큰 발급, 주식일별주문체결조회)만 허용한다.
// 주문 등 다른 API는 호출하지 않으며, 앱키·토큰·계좌번호는 저장하거나 로그로 남기지 않는다.
import { fetchWithTimeout, kstDate, toNum } from './http.js';

export type KisEnv = 'real' | 'demo';

const DOMAIN: Record<KisEnv, string> = {
  real: 'https://openapi.koreainvestment.com:9443',
  demo: 'https://openapivts.koreainvestment.com:29443',
};

export class KisError extends Error {
  constructor(message: string, public code?: string, public status = 400) {
    super(message);
  }
}

export interface KisCreds {
  env: KisEnv;
  appkey: string;
  appsecret: string;
}

export function parseCreds(b: Record<string, unknown>): KisCreds {
  const env = b.env === 'demo' ? 'demo' : b.env === 'real' ? 'real' : null;
  const appkey = typeof b.appkey === 'string' ? b.appkey.trim() : '';
  const appsecret = typeof b.appsecret === 'string' ? b.appsecret.trim() : '';
  if (!env) throw new KisError('실전/모의 구분이 없습니다.');
  if (!/^[A-Za-z0-9]{20,64}$/.test(appkey)) throw new KisError('앱키 형식이 올바르지 않습니다.');
  if (appsecret.length < 100 || appsecret.length > 400 || /\s/.test(appsecret)) throw new KisError('앱시크릿 형식이 올바르지 않습니다.');
  return { env, appkey, appsecret };
}

export async function issueToken(c: KisCreds): Promise<{ token: string; expiresAt: string }> {
  const res = await fetchWithTimeout(`${DOMAIN[c.env]}/oauth2/tokenP`, {
    method: 'POST',
    headers: { 'content-type': 'application/json; charset=utf-8' },
    body: JSON.stringify({ grant_type: 'client_credentials', appkey: c.appkey, appsecret: c.appsecret }),
  });
  const body = (await res.json().catch(() => ({}))) as Record<string, string>;
  if (!res.ok || !body.access_token) {
    const msg = body.error_description || body.msg1 || '';
    if (body.error_code === 'EGW00133' || /1분/.test(msg)) throw new KisError('접근토큰은 1분에 한 번만 발급됩니다. 1분 뒤 다시 시도해 주세요.', 'RATE');
    throw new KisError('앱키·앱시크릿을 확인해 주세요. 실전/모의 구분이 맞는지도 확인해 주세요.', body.error_code, 401);
  }
  // access_token_token_expired: "YYYY-MM-DD HH:MM:SS" (KST)
  const exp = body.access_token_token_expired?.replace(' ', 'T') + '+09:00';
  return { token: body.access_token, expiresAt: new Date(exp).toISOString() };
}

export interface Fill {
  externalId: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:MM:SS
  side: 'BUY' | 'SELL';
  code: string;
  name: string;
  quantity: number;
  price: number; // 평균 체결가
  amount: number; // 총 체결금액
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const ymd = (s: string) => `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;

/** YYYYMMDD 문자열에 개월 수를 더한다 */
function addMonths(d: string, m: number): string {
  const dt = new Date(Date.UTC(+d.slice(0, 4), +d.slice(4, 6) - 1 + m, +d.slice(6, 8)));
  return dt.toISOString().slice(0, 10).replace(/-/g, '');
}
function addDays(d: string, n: number): string {
  const dt = new Date(Date.UTC(+d.slice(0, 4), +d.slice(4, 6) - 1, +d.slice(6, 8) + n));
  return dt.toISOString().slice(0, 10).replace(/-/g, '');
}

interface Segment {
  inner: boolean;
  start: string;
  end: string;
}

/** 3개월 이내/이전 구간으로 나누고, 이전 구간은 3개월씩 잘라 조회 부담을 줄인다 */
export function planSegments(start: string, end: string, today = kstDate()): Segment[] {
  const boundary = addMonths(today, -3); // 이 날짜부터는 '3개월 이내'
  const segs: Segment[] = [];
  if (start < boundary) {
    let s = start;
    const beforeEnd = end < boundary ? end : addDays(boundary, -1);
    while (s <= beforeEnd) {
      const e = addDays(addMonths(s, 3), -1);
      segs.push({ inner: false, start: s, end: e < beforeEnd ? e : beforeEnd });
      s = addMonths(s, 3);
    }
  }
  if (end >= boundary) segs.push({ inner: true, start: start > boundary ? start : boundary, end });
  return segs;
}

export async function fetchFills(c: KisCreds, token: string, account: string, start: string, end: string): Promise<{ fills: Fill[]; truncated: boolean }> {
  const m = /^(\d{8})-?(\d{2})$/.exec(account.trim());
  if (!m) throw new KisError('계좌번호는 숫자 8자리-2자리 형식으로 입력해 주세요.');
  const [, cano, prdt] = m;

  const fills = new Map<string, Fill>();
  let truncated = false;
  const gap = c.env === 'demo' ? 600 : 80; // 모의 초당 2건, 실전 초당 20건 제한
  const maxPages = 40;

  for (const seg of planSegments(start, end)) {
    const trId = c.env === 'real' ? (seg.inner ? 'TTTC0081R' : 'CTSC9215R') : seg.inner ? 'VTTC0081R' : 'VTSC9215R';
    let fk = '';
    let nk = '';
    let trCont = '';
    for (let page = 0; ; page++) {
      if (page >= maxPages) {
        truncated = true;
        break;
      }
      const params = new URLSearchParams({
        CANO: cano,
        ACNT_PRDT_CD: prdt,
        INQR_STRT_DT: seg.start,
        INQR_END_DT: seg.end,
        SLL_BUY_DVSN_CD: '00',
        PDNO: '',
        CCLD_DVSN: '01', // 체결만
        INQR_DVSN: '01', // 정순
        INQR_DVSN_3: '00',
        ORD_GNO_BRNO: '',
        ODNO: '',
        INQR_DVSN_1: '',
        CTX_AREA_FK100: fk,
        CTX_AREA_NK100: nk,
        EXCG_ID_DVSN_CD: 'ALL',
      });
      const res = await fetchWithTimeout(`${DOMAIN[c.env]}/uapi/domestic-stock/v1/trading/inquire-daily-ccld?${params}`, {
        headers: {
          'content-type': 'application/json; charset=utf-8',
          authorization: `Bearer ${token}`,
          appkey: c.appkey,
          appsecret: c.appsecret,
          tr_id: trId,
          tr_cont: trCont,
          custtype: 'P',
        },
      });
      const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (body.rt_cd !== '0') {
        const code = String(body.msg_cd ?? '');
        if (code === 'EGW00123' || code === 'EGW00121') throw new KisError('접근토큰이 만료되었습니다. 다시 연결해 주세요.', 'TOKEN', 401);
        if (code === 'EGW00201') throw new KisError('조회 요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.', 'RATE', 429);
        throw new KisError(String(body.msg1 ?? '체결내역 조회에 실패했습니다.').trim(), code, 502);
      }
      for (const r of (body.output1 as Record<string, string>[]) ?? []) {
        const q = toNum(r.tot_ccld_qty);
        if (q <= 0 || r.cncl_yn === 'Y') continue;
        const side = r.sll_buy_dvsn_cd === '01' ? 'SELL' : r.sll_buy_dvsn_cd === '02' ? 'BUY' : null;
        if (!side) continue;
        const amount = toNum(r.tot_ccld_amt);
        const price = toNum(r.avg_prvs) || (amount && q ? amount / q : 0);
        const id = `KIS-${r.ord_dt}-${r.ord_gno_brno ?? ''}-${r.odno}`;
        fills.set(id, {
          externalId: id,
          date: ymd(r.ord_dt),
          time: r.ord_tmd ? `${r.ord_tmd.slice(0, 2)}:${r.ord_tmd.slice(2, 4)}:${r.ord_tmd.slice(4, 6)}` : '00:00:00',
          side,
          code: r.pdno,
          name: (r.prdt_name ?? '').trim(),
          quantity: q,
          price,
          amount: amount || price * q,
        });
      }
      const next = res.headers.get('tr_cont');
      if (next !== 'M' && next !== 'F') break;
      fk = String(body.ctx_area_fk100 ?? '');
      nk = String(body.ctx_area_nk100 ?? '');
      trCont = 'N';
      await sleep(gap);
    }
    await sleep(gap);
  }
  const list = [...fills.values()].sort((a, b) => (a.date + a.time < b.date + b.time ? -1 : 1));
  return { fills: list, truncated };
}
