import { NextResponse } from "next/server";

/**
 * 요청 본문을 JSON 객체로 읽는다. 본문이 비었거나 JSON 이 아니거나 객체가 아니면
 * (null·배열·숫자 등) 400 응답을 돌려준다. `await req.json()` 을 그대로 쓰면
 * 이런 요청이 예외로 500 이 되어 서버 오류로 기록된다 (cycle 1900 실측).
 */
export async function readJsonObject(
  req: Request
): Promise<
  | { ok: true; body: Record<string, unknown> }
  | { ok: false; response: NextResponse }
> {
  let parsed: unknown;
  try {
    parsed = await req.json();
  } catch {
    return { ok: false, response: badRequest("요청 본문이 올바른 JSON 이 아닙니다.") };
  }
  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { ok: false, response: badRequest("요청 본문은 JSON 객체여야 합니다.") };
  }
  return { ok: true, body: parsed as Record<string, unknown> };
}

function badRequest(error: string): NextResponse {
  return NextResponse.json({ error }, { status: 400 });
}
