/**
 * MDX 본문 검증 로직.
 *
 * CLI 엔트리인 scripts/validate-content.mjs 와 LLM 생성 파이프라인인
 * scripts/generate-lesson.mjs 양쪽에서 재사용됨.
 *
 * A2 Phase 1 축: LLM 출력이 "prompt constraint 를 준수한다" 고 가정하면 안 됨.
 * 생성 직후 검증 + 재생성 루프로 fail-loud.
 */

import matter from "gray-matter";
import { compile } from "@mdx-js/mdx";
import remarkGfm from "remark-gfm";
import { splitFences, mapProse } from "./md-fences.mjs";

/**
 * 줄마다 코드 블록 안(펜스 줄 포함)이면 true. split("\n") 줄 번호와 맞춘다.
 * cycle 1931: 이 파일의 세 검사가 줄 앞 ``` 토글로 코드 블록을 판정해 ~~~ 펜스를 본문으로 취급했다
 * (normalizeNestedHeadings 는 ~~~ 안 "### ## x" 를 고쳐 써 생성 글의 코드 내용을 바꿨다).
 */
function codeLineMask(text) {
  const mask = [];
  splitFences(text).forEach((seg, i) => {
    const n = seg.split("\n").length - 1; // 조각은 줄바꿈으로 끝난다 (마지막 조각 제외)
    for (let k = 0; k < n; k++) mask.push(i % 2 === 1);
    if (!seg.endsWith("\n") && seg !== "") mask.push(i % 2 === 1);
  });
  return mask;
}

/**
 * AI 생성 콘텐츠에서 반복되는 JSX 파싱 함정 탐지.
 * - 본문 텍스트의 {중괄호} → JSX expression 으로 파싱
 * - 본문 텍스트의 <숫자 → JSX 태그 시작으로 파싱
 * - HTML void 태그 self-closing 누락 (<br>, <hr>, <img>)
 */
export function detectJsxTraps(content) {
  const warnings = [];
  const lines = content.split("\n");
  const inCode = codeLineMask(content);
  let inFrontmatter = false;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const lineNum = i + 1;

    if (i === 0 && line.trim() === "---") { inFrontmatter = true; continue; }
    if (inFrontmatter && line.trim() === "---") { inFrontmatter = false; continue; }
    if (inFrontmatter) continue;

    if (inCode[i]) continue;

    const withoutInlineCode = line.replace(/`[^`]+`/g, "");

    const curlyMatch = withoutInlineCode.match(/\{[^}]*[a-zA-Z가-힣][^}]*\}/);
    if (curlyMatch) {
      warnings.push({
        line: lineNum,
        message: `{중괄호} JSX 파싱 위험: "${curlyMatch[0]}" → 인라인 코드(\`)로 감싸거나 괄호()로 교체`,
      });
    }

    const angleBracketNum = withoutInlineCode.match(/<(\d)/);
    if (angleBracketNum) {
      warnings.push({
        line: lineNum,
        message: `<${angleBracketNum[1]} JSX 태그 파싱 위험 → "< ${angleBracketNum[1]}" (공백) 또는 인라인 코드로 감싸기`,
      });
    }

    const voidTag = withoutInlineCode.match(/<(br|hr|img)(?:\s[^>]*)?(?<!\/)>/i);
    if (voidTag) {
      warnings.push({
        line: lineNum,
        message: `<${voidTag[1]}> self-closing 누락 → <${voidTag[1]} /> 로 변경`,
      });
    }
  }
  return warnings;
}

/**
 * 본문 줄바꿈 소실 탐지 — LLM 이 body 를 개행 없이 한 줄로 이어붙여 반환하는 실패 모드.
 * `## 헤딩` 이 문장 뒤에 붙어 ("...입니다.## 다음 섹션") 마크다운 구조·코드 펜스·Mermaid 가 전부 깨진다.
 * 기존 validator (`body.includes("## ")`) 는 이 상태도 통과시킴 → 2026-05~11 scout/gap-pull 12건 누적 (cycle 1632).
 *
 * @param {string} body - frontmatter 제외 본문
 * @returns {string|null} issue 메시지 (정상이면 null)
 */
export function detectCollapsedBody(body) {
  // 정상 fenced code (개행으로 열고 닫힌 블록) + 인라인 코드 제거 후 판정 — 코드 안 `##` 오탐 차단
  // 닫힌 블록만 뺀다 — 안 닫힌 펜스(줄바꿈 소실로 닫는 펜스가 줄 중간에 붙은 경우)는 끝까지 지우면 판정 대상이 사라진다
  const segs = splitFences(body);
  const prose = segs
    .map((seg, i) => (i % 2 === 1 && i !== segs.length - 1 ? "\n" : seg))
    .join("")
    .replace(/`[^`\n]*`/g, "");
  const midLineHeadings = (prose.match(/[^\s#*]#{2,4} \S/g) || []).length;
  if (midLineHeadings >= 2) {
    return `본문 줄바꿈 소실 — 헤딩이 문장 뒤에 붙음 ${midLineHeadings}건 (헤딩/문단/코드 펜스마다 실제 개행 \\n 필수)`;
  }
  return null;
}

/**
 * 본문 중도 잘림 탐지 — (1) 코드 펜스가 열린 채 끝남 (2) 헤딩으로 끝남 (3) 마지막 줄이 문장 중간에서 끝남.
 * CommonMark 는 닫히지 않은 펜스를 "문서 끝까지 코드" 로 허용 → MDX 컴파일·`includes("```")` 검사 모두 통과.
 * 실측 (cycle 1669): 활성 77건이 줄 중간 (`A[`, `f"`) 에서 잘린 채 누적 — auto-ingest PR 브랜치 원본부터 잘림 = 생성 단계 결함.
 * 펜스 규칙: 같은 문자(` 또는 ~) + 여는 길이 이상 + info string 없음 일 때만 닫힘 (````md 안 ``` 중첩 오탐 차단).
 *
 * @param {string} body - frontmatter 제외 본문
 * @returns {string|null} issue 메시지 (정상이면 null)
 */
export function detectTruncatedBody(body) {
  let open = null; // { ch, len, line }
  // cycle 1997: split("\n") 이면 CRLF 줄 끝 \r 이 남아 아래 펜스 정규식 `(.*)$` 가 실패 → 펜스를 하나도 못 봐
  // 안 닫힌 펜스가 lint Malformed Body 를 그대로 통과했다 (md-fences 1994 와 같은 형태).
  const lines = body.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/^\s*(`{3,}|~{3,})(.*)$/);
    if (!m) continue;
    const ch = m[1][0];
    const len = m[1].length;
    if (!open) {
      if (ch === "`" && m[2].includes("`")) continue; // 인라인 코드 (```a``` 류) — 펜스 아님
      open = { ch, len, line: i + 1 };
    } else if (ch === open.ch && len >= open.len && m[2].trim() === "") {
      open = null;
    }
  }
  if (open) {
    return `본문 잘림 — ${open.line}행 코드 펜스가 닫히지 않은 채 끝남 (응답이 중간에 끊김: 본문을 끝까지 완성하고 모든 펜스를 닫을 것)`;
  }
  // 펜스 밖에서 끊긴 경우 — 펜스가 모두 닫혔으므로 마지막 비어 있지 않은 줄은 펜스 줄이거나 본문 줄.
  let lastIdx = lines.length - 1;
  while (lastIdx >= 0 && !lines[lastIdx].trim()) lastIdx--;
  if (lastIdx < 0) return null;
  const last = lines[lastIdx].trim();
  if (/^(`{3,}|~{3,})/.test(last)) return null; // 닫는 펜스로 끝남 = 완결
  if (/^#{1,6}\s/.test(last)) {
    return `본문 잘림 — ${lastIdx + 1}행 헤딩으로 끝남 (마지막 소절이 비어 있음: 소절 본문을 채우거나 헤딩을 지울 것)`;
  }
  if (DANGLING_END.test(last)) {
    return `본문 잘림 — ${lastIdx + 1}행이 문장 중간에서 끝남 (응답이 중간에 끊김: 마지막 문장을 완성할 것)`;
  }
  return null;
}

// 마지막 줄이 이걸로 끝나면 문장이 이어지다 끊긴 것. 마침표 없는 목록 항목은 정상이라 "종결 부호 없음" 은 쓰지 않음.
// 실측 (cycle 1727, 활성 1,150건): 이 패턴 4건 전부 실제 끊김, 오탐 0. `의/와/과/이/가` 는 정의·결과·효과 같은
// 명사 끝과 겹쳐 제외, `/` 는 URL 끝과 겹쳐 제외.
const DANGLING_END = /([,，(\[{=]|하고|이며|하며|그리고|또는|및|을|를|은|는|에서|으로|에게)$/;

/**
 * 중첩 헤딩 마커 정규화 — LLM 이 prompt 의 `"## 트레이드오프"` 리터럴을 다른 헤딩/볼드로 감싸는 패턴.
 *   `### ## 트레이드오프`  → `## 트레이드오프`   (cycle 1632 실측 18건)
 *   `**## 실전 체크리스트**` → `## 실전 체크리스트` (1건)
 * 렌더 시 "## 트레이드오프" 가 h3 텍스트로 노출 + 섹션 앵커/청크 분할 깨짐. 코드 블록 안은 건드리지 않음.
 *
 * @param {string} body
 * @returns {{ fixed: string, count: number }}
 */
export function normalizeNestedHeadings(body) {
  let count = 0;
  // cycle 1997: CRLF 줄은 끝의 \r 때문에 두 정규식이 모두 실패했다 — \r 을 떼고 판정한 뒤 되붙인다.
  const fixLine = (rawLine) => {
    const cr = rawLine.endsWith("\r") ? "\r" : "";
    const line = cr ? rawLine.slice(0, -1) : rawLine;
    const nested = line.match(/^#{1,4} (#{2,4} .+)$/);
    if (nested) { count++; return nested[1] + cr; }
    const bold = line.match(/^\*\*(#{2,4} [^*]+)\*\*$/);
    if (bold) { count++; return bold[1] + cr; }
    return rawLine;
  };
  const fixed = mapProse(body, (seg) => seg.split("\n").map(fixLine).join("\n"));
  return { fixed, count };
}

/**
 * MDX 콘텐츠 전체 검증 — JSX 함정 탐지 + 실제 컴파일 시도.
 *
 * @param {string} rawOrBody - frontmatter 포함 MDX 또는 본문만. matter() 가 둘 다 처리.
 * @returns {Promise<{valid: boolean, compileError: string|null, jsxWarnings: Array<{line: number, message: string}>}>}
 */
export async function validateMdxContent(rawOrBody) {
  const { content } = matter(rawOrBody);
  const jsxWarnings = detectJsxTraps(content);

  try {
    await compile(content, { remarkPlugins: [remarkGfm] });
    return { valid: true, compileError: null, jsxWarnings };
  } catch (err) {
    return { valid: false, compileError: err.message, jsxWarnings };
  }
}
