import { DataGoError, searchListed } from '../_lib/datago.js';
import { fail, json } from '../_lib/http.js';

export async function GET(request: Request): Promise<Response> {
  const q = new URL(request.url).searchParams.get('q')?.trim() ?? '';
  if (q.length < 1 || q.length > 30) return fail('검색어를 1~30자로 입력해 주세요.');
  try {
    return json({ items: await searchListed(q) });
  } catch (e) {
    return fail(e instanceof DataGoError ? e.message : '종목 검색 중 오류가 발생했습니다.', 502);
  }
}
