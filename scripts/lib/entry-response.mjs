/**
 * 글 생성 응답 형식 — 메타는 JSON, 본문은 JSON 밖의 원문 마크다운.
 *
 * 왜 본문을 JSON 문자열로 받지 않나 (cycle 1766):
 *   JSON 강제 출력에서 모델이 코드 속 `"` 를 이스케이프하지 않으면 그 자리에서 body 문자열이 닫힌다.
 *   응답은 `A["}` 로 끝나고 finishReason 은 STOP 이라 정상 응답처럼 보인다. 과거에 잘린 글 대부분이
 *   `A[`, `print(f`, `{` 처럼 다음 글자가 따옴표인 자리에서 끊겼다. 재시도 지시로는 고칠 수 없다.
 */

import { detectTruncatedBody } from "./mdx-validate.mjs";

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
 * @throws 형식이 어긋나거나, 끝 표시가 없고 본문이 문장 끝으로 끝나지 않은 경우 — 호출부의 재시도로 넘어간다
 */
export function parseEntryResponse(text, { finalSection } = {}) {
  const lines = text.split(/\r?\n/);
  const bodyAt = lines.findIndex((l) => l.trim() === BODY_MARK);
  if (bodyAt === -1) throw new Error(`응답 형식 오류: ${BODY_MARK} 줄이 없음`);
  let endAt = lines.findLastIndex((l) => l.trim() === END_MARK);
  if (endAt <= bodyAt) {
    // 끝 표시만 빠뜨린 완성 응답 (cycle 1944): 12-18~12-25 생성 25건에서 11번 버려졌고, 확인한 원문은
    // 마지막 필수 소절까지 끝난 상태였다 (finishReason=STOP). 끝 표시가 막던 "JSON 문자열이 따옴표에서 닫힘"
    // 은 본문을 JSON 밖으로 뺀 뒤로 생기지 않는다. 그래도 문장 끝만으로는 뒤 소절이 통째로 빠진 응답과
    // 구별이 안 돼 (정상 응답 14개를 줄마다 잘라 보니 17% 가 통과), 프롬프트가 정한 마지막 소절까지 왔을 때만 받는다.
    const tail = lines.slice(bodyAt + 1).join("\n").trim();
    const reason = finalSection ? incompleteReason(tail, finalSection) : "마지막 소절 기준 없음";
    if (reason) throw new Error(`응답이 중간에 끊김: ${END_MARK} 줄이 없음 (${reason})`);
    endAt = lines.length;
  }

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
  // 모델이 제목·설명 안에 줄바꿈을 넣는 일이 있다 (cycle 2011: 보존 글 9편). 한 줄 필드라 공백 하나로 합친다.
  const oneLine = (v) => v.replace(/\s*[\r\n]+\s*/g, " ").trim();
  const { tags, slug, connections } = meta;
  const title = oneLine(meta.title);
  const description = oneLine(meta.description);
  return { title, description, tags, slug, connections, body: lines.slice(bodyAt + 1, endAt).join("\n").trim() };
}

// 마지막 줄이 문장 끝 (종결 부호·종결 어미) 으로 끝나는가. 닫는 펜스·목록 단어로 끝나면 코드 블록이나
// 항목 직후에 멈춘 응답과 구별할 수 없어 받지 않는다 — 거부하면 재시도할 뿐이라 엄격한 쪽이 싸다.
const SENTENCE_END = /([.?!。]|[다요함됨임])[)"'*`」]*$/;

/**
 * 끝 표시 없는 본문이 미완성으로 보이는 이유 (완성이면 null). 이유에 마지막 줄을 넣어 로그만으로 판단하게 한다.
 * @param {string} body
 * @param {{ heading: string, minItems: number }} finalSection 프롬프트가 정한 마지막 소절 — 제목과 최소 목록 항목 수
 */
function incompleteReason(body, { heading, minItems }) {
  if (!body) return "본문 없음";
  const truncated = detectTruncatedBody(body);
  if (truncated) return truncated;
  const lines = body.split("\n");
  const last = lines.filter((l) => l.trim()).at(-1).trim();
  if (!SENTENCE_END.test(last)) return `마지막 줄이 문장 끝이 아님: "${last.slice(-60)}"`;
  const at = lines.findLastIndex((l) => /^##\s/.test(l));
  if (at === -1 || lines[at].trim() !== heading) return `마지막 소절이 ${heading} 가 아님`;
  const items = lines.slice(at + 1).filter((l) => /^\s*[-*]\s/.test(l)).length;
  if (items < minItems) return `${heading} 항목 ${items}개 (최소 ${minItems})`;
  if (!/^\s*[-*]\s/.test(last)) return `${heading} 이 목록 항목으로 끝나지 않음`;
  return null;
}
