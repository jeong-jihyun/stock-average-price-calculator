import { fail, json, kstDate } from '../_lib/http.js';
import { fetchFills, KisError, parseCreds } from '../_lib/kis.js';

/**
 * POST /api/kis/fills { env, appkey, appsecret, token, account, start, end }
 * 국내주식 체결내역(조회 전용)을 정리해 돌려준다. 서버에는 아무것도 저장하지 않는다.
 */
export async function POST(request: Request): Promise<Response> {
  try {
    const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const creds = parseCreds(b);
    const token = typeof b.token === 'string' ? b.token.trim() : '';
    if (!token || token.length > 2000) throw new KisError('먼저 한국투자증권에 연결해 주세요.', 'TOKEN', 401);
    const start = String(b.start ?? '').replace(/-/g, '');
    const end = String(b.end ?? '').replace(/-/g, '');
    if (!/^\d{8}$/.test(start) || !/^\d{8}$/.test(end) || start > end) throw new KisError('조회 기간을 확인해 주세요.');
    if (end > kstDate()) throw new KisError('종료일은 오늘 이후로 지정할 수 없습니다.');
    if (start < '20000101') throw new KisError('시작일이 너무 이릅니다.');
    return json(await fetchFills(creds, token, String(b.account ?? ''), start, end));
  } catch (e) {
    if (e instanceof KisError) return json({ error: e.message, code: e.code }, e.status);
    return fail('체결내역을 가져오는 중 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.', 502);
  }
}
