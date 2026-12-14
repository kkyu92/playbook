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

/**
 * AI 생성 콘텐츠에서 반복되는 JSX 파싱 함정 탐지.
 * - 본문 텍스트의 {중괄호} → JSX expression 으로 파싱
 * - 본문 텍스트의 <숫자 → JSX 태그 시작으로 파싱
 * - HTML void 태그 self-closing 누락 (<br>, <hr>, <img>)
 */
export function detectJsxTraps(content) {
  const warnings = [];
  const lines = content.split("\n");
  let inCodeBlock = false;
  let inFrontmatter = false;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const lineNum = i + 1;

    if (i === 0 && line.trim() === "---") { inFrontmatter = true; continue; }
    if (inFrontmatter && line.trim() === "---") { inFrontmatter = false; continue; }
    if (inFrontmatter) continue;

    if (line.trim().startsWith("```")) { inCodeBlock = !inCodeBlock; continue; }
    if (inCodeBlock) continue;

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
  const prose = body.replace(/^```[^\n]*\n[\s\S]*?^```/gm, "").replace(/`[^`\n]*`/g, "");
  const midLineHeadings = (prose.match(/[^\s#*]#{2,4} \S/g) || []).length;
  if (midLineHeadings >= 2) {
    return `본문 줄바꿈 소실 — 헤딩이 문장 뒤에 붙음 ${midLineHeadings}건 (헤딩/문단/코드 펜스마다 실제 개행 \\n 필수)`;
  }
  return null;
}

/**
 * 본문 중도 잘림 탐지 — 코드 펜스가 열린 채 본문이 끝나는 실패 모드.
 * CommonMark 는 닫히지 않은 펜스를 "문서 끝까지 코드" 로 허용 → MDX 컴파일·`includes("```")` 검사 모두 통과.
 * 실측 (cycle 1669): 활성 77건이 줄 중간 (`A[`, `f"`) 에서 잘린 채 누적 — auto-ingest PR 브랜치 원본부터 잘림 = 생성 단계 결함.
 * 펜스 규칙: 같은 문자(` 또는 ~) + 여는 길이 이상 + info string 없음 일 때만 닫힘 (````md 안 ``` 중첩 오탐 차단).
 *
 * @param {string} body - frontmatter 제외 본문
 * @returns {string|null} issue 메시지 (정상이면 null)
 */
export function detectTruncatedBody(body) {
  let open = null; // { ch, len, line }
  const lines = body.split("\n");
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
  return null;
}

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
  let inCode = false;
  const lines = body.split("\n").map((line) => {
    if (line.trim().startsWith("```")) { inCode = !inCode; return line; }
    if (inCode) return line;
    const nested = line.match(/^#{1,4} (#{2,4} .+)$/);
    if (nested) { count++; return nested[1]; }
    const bold = line.match(/^\*\*(#{2,4} [^*]+)\*\*$/);
    if (bold) { count++; return bold[1]; }
    return line;
  });
  return { fixed: lines.join("\n"), count };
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
