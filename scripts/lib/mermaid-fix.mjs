/**
 * Mermaid 다이어그램 자동 수정 + 검증 로직.
 *
 * CLI 엔트리인 scripts/validate-content.mjs에서 import한다.
 * 테스트 가능하도록 별도 모듈로 분리됨 (scripts/__tests__/mermaid-fix.test.mjs).
 *
 * ⚠️ 이 모듈을 수정할 때는 반드시 회귀 테스트를 먼저 돌려야 함:
 *     npx vitest run scripts/__tests__/
 *
 * 과거에 두 가지 버그가 있었음:
 *
 * 1) 슬라이싱 오프셋 어긋남 (되쓰기는 이제 applyMermaidAutoFix — 펜스 파서 기준, cycle 1992) — 호출 측에서 `content`(frontmatter 제거본) 기준으로
 *    mermaid 블록 위치를 찾아 `raw`(frontmatter 포함)에 적용했던 버그. 이제 호출 측은
 *    반드시 `raw` 기준으로 indexOf 해야 함.
 *
 * 2) 정규식 누적 매치 — `[A-Z]\d*\[([^\[\]]*\(...)\]` 가 이미 따옴표가 붙은 라벨에도
 *    매치해서 매 실행마다 따옴표가 중첩되던 버그. negative lookahead `(?!")` +
 *    라벨 문자 클래스에서 `"` 제외로 수정됨.
 */

import { mapFencedBlocks } from "./md-fences.mjs";

const CYLINDER_SHAPE_RE = /^\(.*\)$/;

/**
 * Mermaid 코드 블록을 받아 자동 수정 + 유효성 검증.
 *
 * @param {string} code - mermaid 코드 블록 본문 (``` 제외)
 * @param {string} [filename] - (로깅용, 현재 미사용)
 * @returns {{ fixed: string, autoFixed: boolean, errors: Array<{line:number,message:string}> }}
 */
export function fixAndValidateMermaid(code, _filename) {
  let fixed = code;
  const errors = [];

  // AUTO-FIX #0a: HTML 엔티티로 바뀐 화살표 되돌리기 — `--&gt;` → `-->`
  fixed = fixed.replace(/(-{2,}|={2,}|-\.+-)&gt;/g, "$1>");

  // AUTO-FIX #0b: `SubGraph` → `subgraph` (키워드는 소문자만 유효). 아래 #2 가 이름을 따옴표로 감싸므로 먼저 돈다
  fixed = fixed.replace(/^(\s*)subgraph(?=\s)/gim, "$1subgraph");

  // AUTO-FIX #1: 노드 라벨의 괄호를 따옴표로 감싸기
  // 패턴: A[label (with parens)] → A["label (with parens)"]
  // ⚠️ 이미 따옴표가 있는 라벨은 건너뛰어야 함 (negative lookahead `(?!")`).
  //    안 그러면 매 실행마다 따옴표가 누적: D["x"] → D[""x""] → D["""x"""] ...
  // ⚠️ (?<!\w): 다중 문자 ID 내부 대문자 오매칭 방지 (예: DB[(x)] 에서 B 매칭 차단).
  // ⚠️ (?!\([\w"]): 실린더 shape [(text)] / [("text")] 은 유효 Mermaid 문법 — 건너뜀.
  fixed = fixed.replace(
    /(?<!\w)([A-Z]\d*)\[(?!")(?!\([\w"])([^\[\]"]*\([^\[\]"]*\)[^\[\]"]*)\]/g,
    '$1["$2"]',
  );

  // AUTO-FIX #2: subgraph 공백 bare id → quoted
  // 패턴: `subgraph Data Flow` → `subgraph "Data Flow"`
  // Skip: 이미 quoted, id + bracket label, 공백 없는 id, bracket/brace 포함
  fixed = fixed
    .split("\n")
    .map((line) => {
      const m = line.match(/^(\s*)subgraph\s+(.+?)\s*$/);
      if (!m) return line;
      const indent = m[1];
      const rest = m[2];
      if (/^".+"$/.test(rest)) return line; // 이미 quoted
      if (/^[\w-]+$/.test(rest)) return line; // id only (공백 없음)
      if (/^[\w-]+\s*\[".+"\]$/.test(rest)) return line; // valid id ["label"] form

      // AUTO-FIX #2b: invalid id (공백/특수문자) + bracket label
      // 패턴: `subgraph Orchestration & Automation ["MLOps Platform"]`
      // → `subgraph orchestration_automation ["Orchestration & Automation — MLOps Platform"]`
      // Mermaid id 는 \w+ 만 허용 → invalid id 부분을 normalize 하고 label 에 양쪽 정보 결합.
      // 5번째 재발 (2026-04-26 PR #39) 후 추가.
      const bracketMatch = rest.match(/^(.+?)\s*\["([^"]+)"\]\s*$/);
      if (bracketMatch) {
        const idPart = bracketMatch[1].trim();
        const labelPart = bracketMatch[2];
        // valid id 형식이면 위 분기에서 이미 통과 — 여기 도달하면 invalid
        if (idPart && !/^[\w-]+$/.test(idPart)) {
          const normalizedId =
            idPart
              .toLowerCase()
              .replace(/[^\w]+/g, "_")
              .replace(/^_|_$/g, "") || "group";
          return `${indent}subgraph ${normalizedId} ["${idPart} — ${labelPart}"]`;
        }
      }

      if (/\s/.test(rest) && !/[\[\]{}]/.test(rest)) {
        return `${indent}subgraph "${rest}"`;
      }
      return line;
    })
    .join("\n");

  // AUTO-FIX #3: 화살표(엣지) 라벨의 괄호를 따옴표로 감싸기
  // 패턴: A -->|label (with parens)| B → A -->|"label (with parens)"| B
  // AUTO-FIX #1(노드 라벨)과 동일한 문제가 화살표 라벨에도 존재 — LLM 이 validation
  // 피드백 받고 재시도해도 괄호 제거 대신 괄호 유지인 채 재생성하는 패턴 재발
  // (2026-10-24 daily-ingest gap-pull 3/3 validation 실패 — harness-engineering 엔트리 생성 불가).
  // ⚠️ 이미 따옴표로 감싼 라벨은 건너뜀 (negative lookahead `(?!")`).
  // ⚠️ 화살표 토큰 바로 뒤의 `|...|` 만 라벨로 본다 + 라벨 문자 클래스에서 개행 제외.
  //    이전 정규식 `\|(?!")([^|"]*\(...\)[^|"]*)\|` 는 한 라벨의 닫는 `|` 부터 다음 라벨의
  //    여는 `|` 까지 (개행·노드 `B(...)` 포함) 를 라벨로 오인 → `|" B(...)\n A -->"|` 형태로
  //    따옴표를 주입했음 (e2fdbe65, 18 파일 33줄 손상).
  fixed = fixed.replace(
    /((?:-{2,}|={2,}|-\.+-)[>xo]?\s*)\|(?!")([^|"\n]*\([^|"\n]*\)[^|"\n]*)\|/g,
    '$1|"$2"|',
  );

  // AUTO-FIX #4: 마름모 라벨의 괄호를 따옴표로 감싸기 — B{계획 (LLM)} → B{"계획 (LLM)"}
  // cycle 1747: #1 은 `[...]`, #3 은 `|...|` 만 봐서 이 형태가 검증까지 통과했고, 화면에서 안 그려진
  // 다이어그램의 대부분이었다. flowchart 전용 — 다른 종류(classDiagram 등)의 `{}` 는 라벨이 아니다.
  // ⚠️ 육각형 `{{ }}`, 이미 따옴표가 든 라벨, 여러 줄 라벨은 건너뜀 (남은 건 mermaid-parse.mjs 가 잡음).
  if (/^\s*(?:%%[^\n]*\n\s*)*(?:graph|flowchart)\b/.test(fixed)) {
    fixed = fixed.replace(/(?<=\w)\{(?!\{)([^{}"\n]*[()][^{}"\n]*)\}(?!\})/g, '{"$1"}');
  }

  // AUTO-FIX #5: 노드 id 와 모양 괄호 사이 공백 제거 — `AgentHarness ["x"]` → `AgentHarness["x"]`
  // cycle 1924: 실제 파서가 이 공백을 거부하는데 생성 모델이 재시도 3회 모두 같은 형태로 내보내 scout 글이
  // 버려졌다 (12-24 Firecracker/gVisor). subgraph 의 `subgraph id ["제목"]` 은 정상 문법이라 손대지 않는다.
  // 줄 맨 앞과 화살표(`-->` `---` `==>` `-.->`, 뒤의 `|라벨|` 포함) 바로 뒤의 id 만 본다 —
  // `A -- 설명 (x) --> B` 같은 엣지 설명 글은 `--` 뒤에 공백이 와서 해당하지 않는다.
  // ⚠️ `&` 뒤는 보지 않는다: 엣지 설명·라벨 안의 `Analysis & Context (Logs)` 까지 `Context(Logs)` 로 붙였다
  //    (첫 구현에서 기존 글 5편 손상). 따옴표 안 글자도 가려 두고 바꾼다.
  if (/^\s*(?:%%[^\n]*\n\s*)*(?:graph|flowchart)\b/.test(fixed)) {
    fixed = fixed
      .split("\n")
      .map((line) => {
        if (/^\s*(?:subgraph|style|classDef|class|click|linkStyle|direction|end|%%)\b/.test(line)) return line;
        const quoted = [];
        const masked = line.replace(/"[^"\n]*"/g, (q) => `\u0000${quoted.push(q) - 1}\u0000`);
        const out = masked.replace(
          /(^\s*|(?:-{2,}>|={2,}>|-\.+->|-{3,}|={3,}|-\.+-)\s*(?:\|[^|\n]*\|\s*)?)([A-Za-z_][\w-]*)[ \t]+(?=[[({])/g,
          "$1$2",
        );
        return out === masked ? line : out.replace(/\u0000(\d+)\u0000/g, (_, i) => quoted[i]);
      })
      .join("\n");
  }

  const fixedLines = fixed.split("\n");
  const fixedContent = fixed;
  // 아래 2~4 번 검사는 flowchart 문법 (`[라벨]`, `-->|라벨|`) 기준이다. sequenceDiagram 메시지의 `f[x (y)]`,
  // gantt 작업명, timeline·stateDiagram 텍스트는 실제 파서가 통과시키는데 이 검사가 거부해 생성 글을
  // 버렸다 (cycle 1787 대조: 5종 모두 parser ok / regex 거부). 다른 종류는 mermaid-parse.mjs 가 최종 판정.
  const isFlowchart = /^\s*(?:%%[^\n]*\n\s*)*(?:graph|flowchart)\b/.test(fixed);

  // 수정 후 유효성 검증 (auto-fix 여부와 무관하게 항상 실행)
  fixedLines.forEach((line, i) => {
    const trimmed = line.trim();
    const lineNum = i + 1;

    // 1. subgraph 검증
    const subgraphMatch = trimmed.match(/^subgraph\s+(.+)$/);
    if (subgraphMatch) {
      const rest = subgraphMatch[1];
      // `subgraph id [제목]` 도 정상 문법 — 따옴표 강제로 생성 글이 버려졌음 (#6222, cycle 1786)
      const bracketLabelForm = /^[\w-]+\s*\[(?:".+"|[^[\](){}"]+)\]\s*$/;
      const quotedForm = /^".+"\s*$/;
      const idOnlyForm = /^[\w-]+\s*$/;
      if (
        !bracketLabelForm.test(rest) &&
        !quotedForm.test(rest) &&
        !idOnlyForm.test(rest)
      ) {
        if (/[()\[\]{}:;&]/.test(rest) || /\s/.test(rest)) {
          errors.push({
            line: lineNum,
            message: `subgraph 형식 오류: "${rest}". 유효 형식: "subgraph id", 'subgraph id ["label"]', 'subgraph "name"'`,
          });
        }
      }
    }

    if (!isFlowchart) return;

    // 2. 노드 라벨 검증 (자동 수정 후 남은 문제)
    const nodeBracketMatches = trimmed.matchAll(/\[([^\]]+)\]/g);
    for (const m of nodeBracketMatches) {
      const label = m[1];
      // Mermaid cylinder shape [(text)] or [("text")] — valid syntax, skip
      const isCylinderShape = CYLINDER_SHAPE_RE.test(label);
      if (/[()]/.test(label) && !label.startsWith('"') && !label.endsWith('"') && !isCylinderShape) {
        errors.push({
          line: lineNum,
          message: `노드 라벨에 괄호 사용: "${label}". 수정: ["${label}"]`,
        });
      }
    }

    // 3. 화살표 라벨 검증 (이미 quoted 된 라벨은 유효 — AUTO-FIX #3 반영 전 버그:
    //    quote 여부 무관하게 괄호만 보고 에러 처리 → 3회 재시도 후에도 영구 실패)
    const arrowLabelMatch = trimmed.match(/\|([^|]+)\|/);
    if (
      arrowLabelMatch &&
      /[()]/.test(arrowLabelMatch[1]) &&
      !(arrowLabelMatch[1].startsWith('"') && arrowLabelMatch[1].endsWith('"'))
    ) {
      errors.push({
        line: lineNum,
        message: `화살표 라벨에 괄호: "${arrowLabelMatch[1]}". 괄호 제거하거나 따옴표 사용`,
      });
    }

    // 4. stray 따옴표 화살표 라벨 (구 AUTO-FIX #3 손상 흔적): `-->"|x|` 또는 `|x|"` (라벨이 따옴표로 시작 안 함)
    //    정상 quoted 라벨은 `|"x"|` 형태라 둘 다 해당 없음.
    if (/(?:-{2,}|={2,}|-\.+-)[>xo]?\s*"\|/.test(trimmed) || /(?:-{2,}|={2,}|-\.+-)[>xo]?\s*\|(?!")[^|\n]*\|"/.test(trimmed)) {
      errors.push({
        line: lineNum,
        message: `화살표 라벨 바깥 stray 따옴표: "${trimmed}". 수정: -->|label| 또는 -->|"label"|`,
      });
    }
  });

  return { fixed: fixedContent, autoFixed: fixedContent !== code, errors };
}

/**
 * 본문의 ```mermaid 블록마다 fixAndValidateMermaid 적용.
 * 치환은 함수 replacer 로 — 문자열 replacement 는 `$'`·`$&`·`$$` 를 특수 패턴으로 해석해
 * 블록 안에 그 문자가 있으면 뒤쪽 본문이 복제·오염된다 (cycle 1685).
 * validate-content 도 이 함수로 되쓴다 (cycle 1992): 이전엔 raw.indexOf("```mermaid\n" + code) 로 찾아
 * ~~~mermaid·```mermaid title=…·인용/목록 안 블록은 파일에 안 써졌는데, 검사는 고친 코드로 돌아 "정상" 판정했다.
 */
export function applyMermaidAutoFix(body) {
  const issues = [];
  let autoFixed = false;
  // ``` 와 ~~~ 둘 다, ~~~ 안의 ```mermaid 예시는 건드리지 않는다 (cycle 1932)
  const out = mapFencedBlocks(body, (block) => {
    if (block.lang !== "mermaid") return null;
    const result = fixAndValidateMermaid(block.code + "\n");
    for (const e of result.errors) issues.push(`Mermaid line ~${e.line}: ${e.message}`);
    if (!result.autoFixed) return null;
    autoFixed = true;
    // 목록 들여쓰기·인용 표시(`> `)를 코드 줄마다 되돌린다 — 빠지면 목록/인용이 끊겨 블록이 깨진다 (cycle 1939)
    const fixed = result.fixed
      .replace(/\n$/, "")
      .split("\n")
      .map((l) => block.prefix + l)
      .join(block.eol) + block.eol;
    // eol: CRLF 파일은 CRLF 로 되쓴다 (cycle 1994)
    return block.openLine + block.eol + fixed + (block.closeLine == null ? "" : block.closeLine + block.eol);
  });
  return { body: out, autoFixed, issues };
}
