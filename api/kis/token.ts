import { fail, json } from '../_lib/http.js';
import { issueToken, KisError, parseCreds } from '../_lib/kis.js';

/** POST /api/kis/token { env, appkey, appsecret } → { token, expiresAt } (서버에 저장하지 않음) */
export async function POST(request: Request): Promise<Response> {
  try {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    return json(await issueToken(parseCreds(body)));
  } catch (e) {
    if (e instanceof KisError) return json({ error: e.message, code: e.code }, e.status);
    return fail('한국투자증권 연결 중 오류가 발생했습니다.', 502);
  }
}
