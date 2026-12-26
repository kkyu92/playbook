/**
 * 제목에서 만든 slug 를 파일 이름으로 써도 되는 길이로 자른다 (cycle 1952).
 *
 * 관리자 '발행'(src/lib/entry-slug.ts)과 `pnpm new-entry` 는 제목 길이에 제한이 없었다.
 * 한글 86자 제목이면 `<slug>.mdx` 가 255바이트를 넘는다 — macOS(APFS) 는 글자 수로 세서
 * 만들어지지만, Linux 는 파일 이름 한도가 255바이트라 GitHub Actions 체크아웃과 Vercel 빌드가
 * 저장소를 받지 못한다. 한 글이 모든 CI·배포를 막는다.
 *
 * 한도 근거: Linux NAME_MAX 255바이트. 빌드는 같은 이름에 `.segments` 를 붙인 폴더를 만들고,
 * 비ASCII slug 를 퍼센트 인코딩한 이름으로 쓸 가능성이 있어(Next `encodedPathname`)
 * 인코딩된 길이로 잰다: 255 − ".segments"(9) = 246 에서 여유를 두고 200.
 * 영문 slug 200자 / 한글 22자. 현재 가장 긴 slug 는 영문 80자라 기존 글에는 영향이 없다.
 * 자동 생성 경로(generate-lesson.mjs)는 이미 영문 60자로 자른다.
 */
export const MAX_SLUG_ENCODED_LENGTH = 200;

export function fitSlugLength(slug, max = MAX_SLUG_ENCODED_LENGTH) {
  if (encodeURIComponent(slug).length <= max) return slug;
  let out = "";
  let len = 0;
  for (const ch of slug) {
    const add = encodeURIComponent(ch).length;
    if (len + add > max) break;
    out += ch;
    len += add;
  }
  return out.replace(/-+$/, "");
}
