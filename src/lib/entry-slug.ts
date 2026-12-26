import { fitSlugLength } from "../../scripts/lib/slug-length.mjs";

/**
 * 관리자 '발행' 의 제목 → 파일 slug.
 *
 * 이전 규칙(`[^a-z0-9가-힣\s-]` 제거 → 공백을 `-`)은 관리자가 직접 쓰는 제목에서 깨졌다 (cycle 1906 실측):
 * - 기호뿐·일본어 제목(`???`, `カタカナ`) → 빈 slug → `content/<카테고리>/.mdx` 로 저장돼 글로 열 수 없음
 * - 앞뒤 공백·끝 기호(`무엇인가 ?`) → `무엇인가-` 처럼 하이픈으로 끝남 (`trim()` 이 공백만 지움)
 * - 한글 자모(`ㅋㅋ`)·악센트 글자(`café`) 가 지워짐
 *
 * 글자·숫자는 문자 종류와 무관하게 남기고 (`/wiki` 는 cycle 1905 부터 비ASCII slug 를 연다),
 * 나머지는 `-` 로 바꾼 뒤 앞뒤 `-` 를 지운다. 남는 게 없으면 null — 호출측이 400 으로 돌려준다.
 * 긴 제목은 Linux 파일 이름 한도 안으로 자른다 (scripts/lib/slug-length.mjs, cycle 1952).
 */
export function slugFromTitle(title: string): string | null {
  const slug = title
    .normalize("NFC")
    .toLowerCase()
    .replace(/['’]/g, "") // don't → dont (단어 중간 분리 방지)
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "");
  return fitSlugLength(slug) || null;
}
