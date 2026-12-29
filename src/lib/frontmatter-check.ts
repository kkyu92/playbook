import { NextResponse } from "next/server";
import { frontmatterFieldErrors } from "../../scripts/lib/frontmatter-lists.mjs";

/**
 * zod 를 통과한 frontmatter 에 lint 와 같은 필드 검사를 돌린다. 오류가 있으면 400 응답, 없으면 null.
 * zod 만 보면 빈 제목·형식 틀린 날짜·중복 태그 등이 저장돼 main 커밋이 CI lint 에서 막힌다 (cycle 2013).
 * 편집 화면은 error 문자열만 보여주므로 무엇이 틀렸는지 error 에 직접 적는다.
 */
export function fieldErrorResponse(data: Record<string, unknown>, slug: string): NextResponse | null {
  const errors: string[] = frontmatterFieldErrors(data, slug);
  if (!errors.length) return null;
  return NextResponse.json(
    { error: `프론트매터 검증 실패: ${errors.join(" / ")}`, details: errors },
    { status: 400 }
  );
}
