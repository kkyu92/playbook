/**
 * 글 생성 응답 형식 — 메타는 JSON, 본문은 JSON 밖의 원문 마크다운.
 *
 * 왜 본문을 JSON 문자열로 받지 않나 (cycle 1766):
 *   JSON 강제 출력에서 모델이 코드 속 `"` 를 이스케이프하지 않으면 그 자리에서 body 문자열이 닫힌다.
 *   응답은 `A["}` 로 끝나고 finishReason 은 STOP 이라 정상 응답처럼 보인다. 과거에 잘린 글 대부분이
 *   `A[`, `print(f`, `{` 처럼 다음 글자가 따옴표인 자리에서 끊겼다. 재시도 지시로는 고칠 수 없다.
 */

const BODY_MARK = "===BODY===";
const END_MARK = "===END===";

export const ENTRY_FORMAT_INSTRUCTIONS = `## 출력 형식 (이 형식 외의 글자를 앞뒤에 붙이지 않는다)

메타데이터 JSON, ${BODY_MARK} 한 줄, 마크다운 본문, ${END_MARK} 한 줄 순서로 출력한다.
본문은 JSON 이 아니므로 따옴표와 줄바꿈을 이스케이프하지 말고 그대로 쓴다.

{"title": "제목", "description": "한 줄 설명", "tags": ["tag-a", "tag-b", "tag-c"], "slug": "kebab-case-slug", "connections": ["category/slug"]}
${BODY_MARK}
(마크다운 본문)
${END_MARK}`;

const isText = (v) => typeof v === "string" && v.trim() !== "";
const isTextList = (v) => Array.isArray(v) && v.every(isText);

/**
 * @param {string} text 모델 응답 원문
 * @returns {{ title: string, description: string, tags: string[], slug: string, connections: string[], body: string }}
 * @throws 형식이 어긋나거나 끝 표시 전에 끊긴 경우 — 호출부의 재시도로 넘어간다
 */
export function parseEntryResponse(text) {
  const lines = text.split(/\r?\n/);
  const bodyAt = lines.findIndex((l) => l.trim() === BODY_MARK);
  if (bodyAt === -1) throw new Error(`응답 형식 오류: ${BODY_MARK} 줄이 없음`);
  const endAt = lines.findLastIndex((l) => l.trim() === END_MARK);
  if (endAt <= bodyAt) throw new Error(`응답이 중간에 끊김: ${END_MARK} 줄이 없음`);

  const metaText = lines
    .slice(0, bodyAt)
    .filter((l) => !/^\s*```(?:json)?\s*$/i.test(l))
    .join("\n");
  const meta = JSON.parse(metaText);
  if (!meta || typeof meta !== "object" || Array.isArray(meta)) throw new Error("응답 형식 오류: 메타가 JSON 객체가 아님");
  for (const key of ["title", "description", "slug"]) {
    if (!isText(meta[key])) throw new Error(`응답 형식 오류: ${key} 가 빈 값이거나 문자열이 아님`);
  }
  for (const key of ["tags", "connections"]) {
    if (!isTextList(meta[key])) throw new Error(`응답 형식 오류: ${key} 가 문자열 배열이 아님`);
  }
  const { title, description, tags, slug, connections } = meta;
  return { title, description, tags, slug, connections, body: lines.slice(bodyAt + 1, endAt).join("\n").trim() };
}
