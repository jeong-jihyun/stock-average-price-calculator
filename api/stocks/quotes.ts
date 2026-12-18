import { DataGoError, getQuote } from '../_lib/datago.js';
import { fail, json } from '../_lib/http.js';

/** GET /api/stocks/quotes?codes=005930,000660 — 최대 30종목, 전일 종가 */
export async function GET(request: Request): Promise<Response> {
  const codes = [...new Set((new URL(request.url).searchParams.get('codes') ?? '').split(',').map((c) => c.trim()).filter((c) => /^[0-9A-Z]{6}$/.test(c)))];
  if (!codes.length) return fail('종목코드가 없습니다.');
  if (codes.length > 30) return fail('한 번에 30종목까지 조회할 수 있습니다.');
  try {
    const results = await Promise.all(codes.map((c) => getQuote(c).catch((e) => (e instanceof DataGoError ? Promise.reject(e) : null))));
    return json({ quotes: results.filter(Boolean), missing: codes.filter((_, i) => !results[i]) });
  } catch (e) {
    return fail(e instanceof DataGoError ? e.message : '시세 조회 중 오류가 발생했습니다.', 502);
  }
}
