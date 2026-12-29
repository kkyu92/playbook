/**
 * 회귀 테스트: scripts/lib/mermaid-fix.mjs 의 fixAndValidateMermaid + slicing 로직.
 *
 * 과거 두 가지 버그를 박제:
 *   Bug 1 — 슬라이싱 오프셋 어긋남 (content vs raw 기준 혼용 → 파일 손상)
 *   Bug 2 — 정규식 누적 매치 (이미 quoted 된 라벨에 따옴표 중첩)
 *
 * 둘 다 수정됨. 이 테스트는 회귀를 막기 위함.
 *
 * 접근 방식: **함수 직접 import** (white-box). validate-content.mjs 의
 * 슬라이싱 동작도 함수가 반환한 fixed 블록을 raw 기준으로 substring 치환한
 * 것과 동일하게 재현해서 검증한다.
 */

import { describe, it, expect } from "vitest";
import { fixAndValidateMermaid } from "../lib/mermaid-fix.mjs";

/**
 * validate-content.mjs 의 main() 안에 있는 raw 슬라이싱 로직을 격리해서
 * 재현. raw 기준으로 블록을 찾아 치환한다.
 *
 * @param {string} raw - MDX 파일 전체 (frontmatter 포함)
 * @returns {{ raw: string, autoFixedCount: number }}
 */
function applyMermaidFixesToRaw(raw) {
  // frontmatter 제거된 content 는 블록 내용 추출용도로만 사용하고, 치환은 raw 기준.
  const fence = /```mermaid\n([\s\S]*?)```/g;
  let autoFixedCount = 0;

  // 여러 블록을 순차적으로 처리하되, 각 블록을 raw.indexOf 로 다시 찾음
  // (치환 후 offset이 바뀔 수 있으므로).
  const blocks = [];
  let m;
  // 원본 raw 기반으로 우선 모든 블록의 code만 수집
  const snapshot = raw;
  while ((m = fence.exec(snapshot)) !== null) {
    blocks.push(m[1]);
  }

  for (const code of blocks) {
    const { fixed, autoFixed } = fixAndValidateMermaid(code, "test.mdx");
    if (!autoFixed) continue;

    const oldBlockStart = raw.indexOf("```mermaid\n" + code);
    if (oldBlockStart === -1) continue;
    const oldBlockEnd =
      oldBlockStart + ("```mermaid\n" + code + "```").length;
    raw =
      raw.substring(0, oldBlockStart) +
      "```mermaid\n" +
      fixed +
      "```" +
      raw.substring(oldBlockEnd);
    autoFixedCount++;
  }

  return { raw, autoFixedCount };
}

const FRONTMATTER = `---
title: Test Entry
category: harness-engineering
slug: test-entry
date: 2026-04-13
confidence: 3
tags: [test]
summary: 회귀 테스트용 더미 엔트리
---

`;

describe("fixAndValidateMermaid — 정규식 단위 동작", () => {
  it("Case 2: 이미 quoted 라벨은 idempotent — 5회 실행해도 변화 없음", () => {
    const code = `graph LR\n  D --> E["already (quoted)"]\n`;
    let current = code;
    for (let i = 0; i < 5; i++) {
      const { fixed, autoFixed } = fixAndValidateMermaid(current, "x");
      expect(autoFixed).toBe(false);
      expect(fixed).toBe(code);
      current = fixed;
    }
    // 따옴표는 정확히 1쌍만 유지
    expect(current.match(/"/g)?.length).toBe(2);
  });

  it("Case 3: 괄호 없는 정상 라벨은 변경 없음", () => {
    const code = `graph LR\n  A[Sender] --> B[Receiver]\n`;
    const { fixed, autoFixed } = fixAndValidateMermaid(code, "x");
    expect(autoFixed).toBe(false);
    expect(fixed).toBe(code);
  });

  it("Case 6: Mermaid cylinder shape [(text)] 은 에러 없음", () => {
    const code = `graph LR\n  ImageService --> ImageModel[("Image Model")]\n`;
    const { fixed, autoFixed, errors } = fixAndValidateMermaid(code, "x");
    expect(autoFixed).toBe(false);
    expect(errors).toHaveLength(0);
    expect(fixed).toBe(code);
  });

  it("Case 7: cylinder shape 변형 [(bare)] 도 에러 없음", () => {
    const code = `graph LR\n  A --> DB[(Database)]\n`;
    const { fixed, autoFixed, errors } = fixAndValidateMermaid(code, "x");
    expect(autoFixed).toBe(false);
    expect(errors).toHaveLength(0);
    expect(fixed).toBe(code);
  });

  it("Case 8: auto-fix + 남은 validation error(subgraph 형식) 동시 — errors 누락 X", () => {
    // auto-fix(노드 라벨 괄호) + 미수정 에러(subgraph invalid id, 공백+특수문자) 동시 존재 시 둘 다 반환해야 함
    const code = `graph LR\n  subgraph a & b [bad]\n  A --> B[label (with parens)]\n  end\n`;
    const { fixed, autoFixed, errors } = fixAndValidateMermaid(code, "x");
    expect(autoFixed).toBe(true);
    expect(fixed).toContain('B["label (with parens)"]');
    expect(errors.length).toBeGreaterThan(0); // subgraph 에러 누락 X
  });

  it("Case 1 (unit): 괄호 포함 라벨은 따옴표로 감싸짐", () => {
    const code = `graph LR\n  A --> B[label (with parens)]\n`;
    const { fixed, autoFixed } = fixAndValidateMermaid(code, "x");
    expect(autoFixed).toBe(true);
    expect(fixed).toContain('B["label (with parens)"]');
    // 한 번 더 실행하면 변화 없음 (idempotent)
    const second = fixAndValidateMermaid(fixed, "x");
    expect(second.autoFixed).toBe(false);
    expect(second.fixed).toBe(fixed);
  });

  it("Case 9: 화살표 라벨 괄호 — auto-fix 되어 따옴표로 감싸짐 (2026-10-24 gap-pull 사고)", () => {
    const code = `graph LR\n  X-->|bad (parens)| Y\n`;
    const { fixed, autoFixed, errors } = fixAndValidateMermaid(code, "x");
    expect(autoFixed).toBe(true);
    expect(fixed).toContain('|"bad (parens)"|');
    expect(errors).toHaveLength(0);
    // idempotent
    const second = fixAndValidateMermaid(fixed, "x");
    expect(second.autoFixed).toBe(false);
    expect(second.fixed).toBe(fixed);
  });

  it("Case 10: 이미 quoted 화살표 라벨은 에러로 재플래그되지 않음 (validation 영구 실패 버그)", () => {
    const code = `graph LR\n  A -->|"3. Route to Baseline (e.g., 90%)"| B\n`;
    const { fixed, autoFixed, errors } = fixAndValidateMermaid(code, "x");
    expect(autoFixed).toBe(false);
    expect(errors).toHaveLength(0);
    expect(fixed).toBe(code);
  });

  it("Case 11: 화살표 라벨 + 노드 라벨 둘 다 괄호 포함 — 둘 다 auto-fix", () => {
    const code = `graph LR\n  A[node (label)] -->|edge (label)| B\n`;
    const { fixed, autoFixed, errors } = fixAndValidateMermaid(code, "x");
    expect(autoFixed).toBe(true);
    expect(fixed).toContain('A["node (label)"]');
    expect(fixed).toContain('|"edge (label)"|');
    expect(errors).toHaveLength(0);
  });

  it("Case 12: 여러 줄의 화살표 라벨 사이 구간을 라벨로 오인하지 않음 (e2fdbe65 33줄 손상)", () => {
    // 버그: [^|"] 가 개행을 포함 → 줄1 닫는 | 부터 줄2 여는 | 까지를 라벨로 매치,
    // 그 사이 노드 B(...) 괄호 때문에 `|" B(...)\n A -->"|` 로 따옴표 주입.
    const code = `graph TD\n    A[Supervisor] -->|Sets Goals| B(Worker 1)\n    A -->|Monitors| C(Worker 2)\n`;
    const { fixed, autoFixed, errors } = fixAndValidateMermaid(code, "x");
    expect(fixed).toBe(code);
    expect(autoFixed).toBe(false);
    expect(errors).toHaveLength(0);
  });

  it("Case 13: 한 줄 체인에서도 라벨 밖 노드 괄호를 감싸지 않음", () => {
    const code = `graph LR\n  A -->|x| B(node) -->|y| C\n`;
    const { fixed, autoFixed } = fixAndValidateMermaid(code, "x");
    expect(fixed).toBe(code);
    expect(autoFixed).toBe(false);
  });

  it("Case 14: 이미 손상된 stray 따옴표 화살표 라벨은 validation 에러", () => {
    const code = `graph TD\n    A -->|Sets Goals|" B(Worker 1)\n    A -->"|Monitors|" C(Worker 2)\n`;
    const { errors } = fixAndValidateMermaid(code, "x");
    expect(errors.length).toBeGreaterThanOrEqual(2);
  });

  it("Case 15: 한 줄에 quoted 라벨 2개는 stray 따옴표 오탐 아님", () => {
    const code = `graph LR\n  A -->|"a (1)"| B -->|"b (2)"| C\n`;
    const { errors, autoFixed } = fixAndValidateMermaid(code, "x");
    expect(errors).toHaveLength(0);
    expect(autoFixed).toBe(false);
  });
});

describe("applyMermaidFixesToRaw — 슬라이싱 회귀 (Bug 1)", () => {
  it("Case 1: frontmatter 가 있어도 mermaid 블록 뒤 Section B 본문이 손상되지 않음", () => {
    const body =
      "## Section A\n\n" +
      "```mermaid\n" +
      "graph LR\n" +
      "  A --> B[label (with parens)]\n" +
      "```\n\n" +
      "## Section B\n\n" +
      "Body content here.\n";
    const raw = FRONTMATTER + body;
    const originalLineCount = raw.split("\n").length;

    const { raw: fixedRaw, autoFixedCount } = applyMermaidFixesToRaw(raw);

    expect(autoFixedCount).toBe(1);
    // 1) mermaid 라벨이 올바르게 quoted
    expect(fixedRaw).toContain('B["label (with parens)"]');
    // 2) Section B 본문이 그대로 존재
    expect(fixedRaw).toContain("## Section B");
    expect(fixedRaw).toContain("Body content here.");
    // 3) frontmatter 가 손상되지 않음
    expect(fixedRaw.startsWith(FRONTMATTER)).toBe(true);
    // 4) 라인 수 동일 (같은 줄만 치환)
    expect(fixedRaw.split("\n").length).toBe(originalLineCount);
    // 5) idempotent — 한 번 더 적용해도 변화 없음
    const second = applyMermaidFixesToRaw(fixedRaw);
    expect(second.autoFixedCount).toBe(0);
    expect(second.raw).toBe(fixedRaw);
  });

  it("Case 4: 동일 파일에 mermaid 블록이 2개일 때, 필요한 블록만 수정되고 다른 블록/구조 보존", () => {
    const body =
      "## Diagram A\n\n" +
      "```mermaid\n" +
      "graph LR\n" +
      "  A --> B[needs (fix)]\n" +
      "```\n\n" +
      "중간 텍스트.\n\n" +
      "## Diagram B\n\n" +
      "```mermaid\n" +
      "graph TD\n" +
      "  X[Plain] --> Y[Another]\n" +
      "```\n\n" +
      "끝 섹션.\n";
    const raw = FRONTMATTER + body;

    const { raw: fixedRaw, autoFixedCount } = applyMermaidFixesToRaw(raw);

    expect(autoFixedCount).toBe(1);
    // 첫 번째 블록만 수정
    expect(fixedRaw).toContain('B["needs (fix)"]');
    // 두 번째 블록은 그대로
    expect(fixedRaw).toContain("X[Plain] --> Y[Another]");
    // 구조 보존
    expect(fixedRaw).toContain("## Diagram A");
    expect(fixedRaw).toContain("## Diagram B");
    expect(fixedRaw).toContain("중간 텍스트.");
    expect(fixedRaw).toContain("끝 섹션.");
    expect(fixedRaw.startsWith(FRONTMATTER)).toBe(true);
  });
});

describe("subgraph 공백 auto-quote (재발 3회 후 추가)", () => {
  it("bare id 공백은 quoted 로 auto-fix", () => {
    const code = `graph TD\n  A --> B\n  subgraph Data Flow\n    A\n    B\n  end\n`;
    const { fixed, autoFixed } = fixAndValidateMermaid(code, "x");
    expect(autoFixed).toBe(true);
    expect(fixed).toContain('subgraph "Data Flow"');
  });

  it("auto-fix 후 idempotent — 5회 실행해도 따옴표 누적 없음", () => {
    const code = `graph TD\n  subgraph Data Flow\n    A\n  end\n`;
    let current = code;
    current = fixAndValidateMermaid(current, "x").fixed; // 1st pass: fix
    for (let i = 0; i < 5; i++) {
      const { fixed, autoFixed } = fixAndValidateMermaid(current, "x");
      expect(autoFixed).toBe(false);
      expect(fixed).toBe(current);
      current = fixed;
    }
    // 따옴표는 정확히 1쌍
    expect(current.match(/subgraph\s+"/g)?.length).toBe(1);
    expect(current).toContain('subgraph "Data Flow"');
  });

  it("공백 없는 id 는 변경 없음", () => {
    const code = `graph TD\n  subgraph DataFlow\n    A\n  end\n`;
    const { fixed, autoFixed } = fixAndValidateMermaid(code, "x");
    expect(autoFixed).toBe(false);
    expect(fixed).toBe(code);
  });

  it("이미 quoted subgraph 는 변경 없음", () => {
    const code = `graph TD\n  subgraph "Data Flow"\n    A\n  end\n`;
    const { fixed, autoFixed } = fixAndValidateMermaid(code, "x");
    expect(autoFixed).toBe(false);
    expect(fixed).toBe(code);
  });

  it("id + bracket label form 은 변경 없음", () => {
    const code = `graph TD\n  subgraph DF ["Data Flow"]\n    A\n  end\n`;
    const { fixed, autoFixed } = fixAndValidateMermaid(code, "x");
    expect(autoFixed).toBe(false);
    expect(fixed).toBe(code);
  });

  it("다중 단어 subgraph 도 auto-quote", () => {
    const code = `graph TD\n  subgraph User Service Layer\n    A\n  end\n`;
    const { fixed, autoFixed } = fixAndValidateMermaid(code, "x");
    expect(autoFixed).toBe(true);
    expect(fixed).toContain('subgraph "User Service Layer"');
  });
});

describe("subgraph invalid id + bracket label (5번째 재발 후 추가)", () => {
  it("공백+특수문자 id + ['label'] → normalized id + 결합 label", () => {
    const code = `graph TD\n  subgraph Orchestration & Automation ["MLOps Platform"]\n    A\n  end\n`;
    const { fixed, autoFixed } = fixAndValidateMermaid(code, "x");
    expect(autoFixed).toBe(true);
    expect(fixed).toContain(
      'subgraph orchestration_automation ["Orchestration & Automation — MLOps Platform"]',
    );
  });

  it("공백만 있는 id + ['label'] 도 normalize", () => {
    const code = `graph TD\n  subgraph Data Pipelines ["Pipelines"]\n    A\n  end\n`;
    const { fixed, autoFixed } = fixAndValidateMermaid(code, "x");
    expect(autoFixed).toBe(true);
    expect(fixed).toContain(
      'subgraph data_pipelines ["Data Pipelines — Pipelines"]',
    );
  });

  it("auto-fix 후 idempotent — 5회 실행해도 누적 없음", () => {
    const code = `graph TD\n  subgraph Foo & Bar ["Label"]\n    A\n  end\n`;
    let current = fixAndValidateMermaid(code, "x").fixed; // 1st pass
    for (let i = 0; i < 5; i++) {
      const { fixed, autoFixed } = fixAndValidateMermaid(current, "x");
      expect(autoFixed).toBe(false);
      expect(fixed).toBe(current);
      current = fixed;
    }
    expect(current).toContain('subgraph foo_bar ["Foo & Bar — Label"]');
  });

  it("valid id + bracket label 은 변경 없음 (회귀 방지)", () => {
    const code = `graph TD\n  subgraph orchestration ["MLOps Platform"]\n    A\n  end\n`;
    const { fixed, autoFixed } = fixAndValidateMermaid(code, "x");
    expect(autoFixed).toBe(false);
    expect(fixed).toBe(code);
  });
});

describe("이미 손상된 파일 (Case 5 — 이전 세션의 자국)", () => {
  it("5쌍 누적된 따옴표 라벨은 정규식이 매치하지 않음 (추가 손상 X)", () => {
    // negative lookahead `(?!")` + 라벨에서 `"` 제외 덕분에 이미 `"` 로 시작하는
    // 라벨은 건드리지 않음. 손상 잔재를 *정규화* 하진 않지만, 최소한
    // *추가로 손상시키지는 않는다*는 것이 이 테스트의 핵심.
    const damaged = `graph LR\n  D --> E["""""label (parens)"""""]\n`;
    const { fixed, autoFixed } = fixAndValidateMermaid(damaged, "x");
    expect(autoFixed).toBe(false);
    expect(fixed).toBe(damaged);

    // 5회 반복해도 절대 추가 따옴표가 쌓이지 않음
    let current = damaged;
    for (let i = 0; i < 5; i++) {
      current = fixAndValidateMermaid(current, "x").fixed;
    }
    expect(current).toBe(damaged);
  });
});

// cycle 1992: 위 재현 함수는 ```mermaid 만 보는 옛 로직을 복제해 실제 CLI 와 어긋나도 통과했다.
// 실제 validate-content.mjs 를 임시 폴더에서 돌려 ~~~·메타 표기·인용 블록도 파일에 써지는지 본다.
describe("validate-content CLI — Mermaid 자동 수정 되쓰기 (펜스 형태 무관)", async () => {
  const { execFileSync } = await import("node:child_process");
  const fs = await import("node:fs");
  const os = await import("node:os");
  const path = await import("node:path");
  const script = path.resolve(__dirname, "../validate-content.mjs");
  const fm = "---\ntitle: t\ncategory: test\nstatus: active\nconfidence: 2\n---\n\n";
  const broken = "flowchart TD\n  A --&gt; B{계획 (LLM)}";
  const cases = {
    tilde: ["~~~mermaid\n", "\n~~~\n", ""],
    meta: ['```mermaid title="x"\n', "\n```\n", ""],
    quote: ["> ```mermaid\n", "\n> ```\n", "> "],
    list: ["- 단계\n\n  ```mermaid\n", "\n  ```\n", "  "],
  };
  it("깨진 블록이 모든 형태에서 고쳐져 저장되고, 두 번째 실행은 그대로", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vc-"));
    try {
      fs.mkdirSync(path.join(dir, "content/test"), { recursive: true });
      for (const [name, [open, close, prefix]] of Object.entries(cases)) {
        const code = broken.split("\n").map((l) => prefix + l).join("\n");
        fs.writeFileSync(path.join(dir, `content/test/${name}.mdx`), fm + open + code + close);
      }
      execFileSync("node", [script], { cwd: dir, encoding: "utf-8" });
      for (const name of Object.keys(cases)) {
        const out = fs.readFileSync(path.join(dir, `content/test/${name}.mdx`), "utf-8");
        expect(out, name).toContain('B{"계획 (LLM)"}');
        expect(out, name).not.toContain("&gt;");
        expect(out.startsWith(fm), name).toBe(true);
      }
      const second = execFileSync("node", [script], { cwd: dir, encoding: "utf-8" });
      expect(second).not.toContain("자동 수정");
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }, 60000);
});

// cycle 1993: quiz options→choices 교정이 파일 전체의 `^    options:` 를 바꿔 본문 yaml 예제를 고쳐 썼고,
// 4칸이 아닌 들여쓰기 quiz 는 교정하지 못했다. 실제 CLI 를 임시 폴더에서 돌려 확인한다.
describe("quiz options → choices 교정 (frontmatter quiz 항목 키만)", async () => {
  const { fixQuizOptionsKey } = await import("../lib/quiz-fix.mjs");
  const matter = (await import("gray-matter")).default;
  const fm = (quiz) => `---\ntitle: t\ncategory: test\nquiz:\n${quiz}\n---\n`;
  const choicesOf = (raw) => matter(raw).data.quiz.map((q) => q.choices);

  it.each([
    ["0칸 목록", "- question: q\n  options: [x, y]\n  answer: 0"],
    ["2칸 목록", "  - question: q\n    options: [x, y]\n    answer: 0"],
    ["4칸 목록 + 블록 형식", "    - question: q\n      options:\n        - x\n        - y\n      answer: 0"],
    ["options 가 항목 첫 키", "  - options: [x, y]\n    question: q\n    answer: 0"],
  ])("%s 를 교정한다", (_, quiz) => {
    expect(choicesOf(fixQuizOptionsKey(fm(quiz)))).toEqual([["x", "y"]]);
  });

  it("CRLF 파일도 교정한다", () => {
    const raw = fm("  - question: q\n    options:\n      - x\n      - y\n    answer: 0").replace(/\n/g, "\r\n");
    expect(choicesOf(fixQuizOptionsKey(raw))).toEqual([["x", "y"]]);
  });

  it("본문 yaml·블록 스칼라 안의 options: 는 건드리지 않는다", () => {
    const raw =
      fm("  - question: q\n    choices: [x, y]\n    answer: 0\n    explanation: |\n      options: 는 옛 이름") +
      "\n```yaml\nservices:\n  db:\n    options: --health-cmd pg_isready\n```\n";
    expect(fixQuizOptionsKey(raw)).toBe(raw);
  });

  it("quiz 밖 frontmatter 키의 options: 는 건드리지 않는다", () => {
    const raw = "---\ntitle: t\nquiz:\n  - question: q\n    choices: [x, y]\n    answer: 0\nmeta:\n    options: keep\n---\n";
    expect(fixQuizOptionsKey(raw)).toBe(raw);
  });

  it("실제 CLI: 본문 예제 보존 + 다른 들여쓰기 quiz 교정 + 두 번째 실행 무변경", async () => {
    const { execFileSync } = await import("node:child_process");
    const fs = await import("node:fs");
    const os = await import("node:os");
    const path = await import("node:path");
    const script = path.resolve(__dirname, "../validate-content.mjs");
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vcq-"));
    try {
      fs.mkdirSync(path.join(dir, "content/test"), { recursive: true });
      const body = "\n```yaml\nservices:\n  db:\n    options: --health-cmd pg_isready\n```\n";
      const keep = fm("  - question: q\n    choices: [x, y]\n    answer: 0") + body;
      const col0 = fm("- question: q\n  options: [x, y]\n  answer: 0") + "\n본문\n";
      fs.writeFileSync(path.join(dir, "content/test/keep.mdx"), keep);
      fs.writeFileSync(path.join(dir, "content/test/col0.mdx"), col0);
      execFileSync("node", [script], { cwd: dir, encoding: "utf-8" });
      expect(fs.readFileSync(path.join(dir, "content/test/keep.mdx"), "utf-8")).toBe(keep);
      expect(choicesOf(fs.readFileSync(path.join(dir, "content/test/col0.mdx"), "utf-8"))).toEqual([["x", "y"]]);
      const second = execFileSync("node", [script], { cwd: dir, encoding: "utf-8" });
      expect(second).not.toContain("자동 교정");
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }, 60000);
});

describe("validate-content CLI — CRLF 파일 (cycle 1994)", () => {
  it("코드 블록이 있는 CRLF 파일에서 죽지 않고, Mermaid 자동 수정은 CRLF 로 되쓴다", async () => {
    const { execFileSync } = await import("node:child_process");
    const fs = await import("node:fs");
    const os = await import("node:os");
    const path = await import("node:path");
    const script = path.resolve(__dirname, "../validate-content.mjs");
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vcr-"));
    try {
      fs.mkdirSync(path.join(dir, "content/test"), { recursive: true });
      const crlf = (s) => s.replace(/\n/g, "\r\n");
      const raw = crlf("---\ntitle: t\n---\n\n```mermaid\ngraph TD\n  A[label (x)] --> B\n```\n\n```python\nx = 1\n```\n");
      const file = path.join(dir, "content/test/a.mdx");
      fs.writeFileSync(file, raw);
      execFileSync("node", [script], { cwd: dir, encoding: "utf-8" });
      const after = fs.readFileSync(file, "utf-8");
      expect(after).toBe(raw.replace("A[label (x)]", 'A["label (x)"]'));
      expect(after.replace(/\r\n/g, "")).not.toContain("\n");
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }, 60000);
});
