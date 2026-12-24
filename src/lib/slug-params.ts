/**
 * catch-all 경로 값(`params.slug`)을 파일 slug 로 바꾼다.
 *
 * Next.js 는 정적으로 만들지 않은 경로의 catch-all 값을 퍼센트 인코딩된 채로 넘긴다.
 * 관리자 '발행' 은 한글 제목을 그대로 파일명에 쓰므로 (`content/agents/한글-제목.mdx`),
 * 디코딩하지 않으면 `%ED%95%9C...mdx` 를 찾다가 404 가 난다 (cycle 1905 실측).
 *
 * 디코딩 결과에 경로 구분자나 `..` 가 생기면 content/ 밖을 가리킬 수 있으니 null.
 */
export function slugFromParams(parts: string[]): string | null {
  const decoded: string[] = [];
  for (const part of parts) {
    let p: string;
    try {
      p = decodeURIComponent(part);
    } catch {
      return null; // 잘못된 % 표기
    }
    if (!p || p === "." || p === ".." || p.includes("/") || p.includes("\\")) return null;
    decoded.push(p);
  }
  return decoded.length ? decoded.join("/") : null;
}
