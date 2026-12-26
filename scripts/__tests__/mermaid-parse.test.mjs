/**
 * 실제 Mermaid 파서 검사 (cycle 1747).
 *
 * mermaid-fix.mjs 의 정규식은 `[...]`·`|...|` 라벨만 봐서 `{라벨 (괄호)}` 같은 블록이
 * "정상" 으로 통과했고, 위키 다이어그램 725개 중 142개가 화면에서 그려지지 않았다.
 */
import { describe, it, expect } from "vitest";
import { fixAndValidateMermaid } from "../lib/mermaid-fix.mjs";
import { parseMermaid } from "../lib/mermaid-parse.mjs";

const fix = (code) => fixAndValidateMermaid(code).fixed;

describe("parseMermaid — 실제 파서", () => {
  it("정상 블록은 null", async () => {
    expect(await parseMermaid('graph TD\n  A["시작 (x)"] --> B{판단}\n')).toBeNull();
  });

  it("구문 오류는 줄 번호와 메시지를 돌려준다", async () => {
    const err = await parseMermaid("graph TD\n  A --> B\n  B --> C{판단 (LLM)}\n");
    expect(err.line).toBe(3);
    expect(err.message).toMatch(/Parse error/);
  });

  it("파서는 통과하지만 그래프 구성에서 던지는 오류도 잡는다 (켜지 않은 참가자 deactivate)", async () => {
    expect(await parseMermaid("sequenceDiagram\n  A->>B: x\n  deactivate B\n")).not.toBeNull();
  });
});

describe("parseMermaid — 배치 단계 오류", () => {
  it("subgraph 가 같은 id 의 노드를 품으면 오류", async () => {
    const err = await parseMermaid("graph TD\n  subgraph Cache\n    A --> Cache\n  end\n");
    expect(err?.message).toMatch(/같은 id/);
    expect(await parseMermaid("graph TD\n  subgraph Cache\n    A --> B\n  end\n  C --> Cache\n")).toBeNull();
  });
});

describe("parseMermaid — 브라우저 전용 API", () => {
  it("gantt 의 없는 날짜는 오류 — 구문은 맞아도 화면에선 Invalid date (cycle 1940)", async () => {
    const bad = "gantt\n  dateFormat YYYY-MM-DD\n  section S\n  Task :a1, 2024-13-45, 3d\n";
    expect((await parseMermaid(bad))?.message).toMatch(/Invalid date/);
    const ok = "gantt\n  dateFormat YYYY-MM-DD\n  section S\n  Task :a1, 2024-01-05, 3d\n  T2 :after a1, 2d\n";
    expect(await parseMermaid(ok)).toBeNull();
  });

  it("sequenceDiagram box 를 오류로 오인하지 않고 window 를 남기지 않는다", async () => {
    expect(await parseMermaid("sequenceDiagram\n  box LLM Adapters\n    participant A\n  end\n  A->>A: x\n")).toBeNull();
    expect("window" in globalThis).toBe(false);
  });
});

describe("AUTO-FIX #0·#4 — 파서가 거부하던 형태", () => {
  it("마름모 라벨의 괄호를 따옴표로 감싼다", async () => {
    const code = "graph TD\n  A --> B{계획 수립 (LLM)};\n  B -->|예| C1{검증(Zod)?}\n";
    expect(await parseMermaid(code)).not.toBeNull();
    const out = fix(code);
    expect(out).toContain('B{"계획 수립 (LLM)"};');
    expect(out).toContain('C1{"검증(Zod)?"}');
    expect(await parseMermaid(out)).toBeNull();
    expect(fix(out)).toBe(out);
  });

  it("육각형 {{ }} · 이미 감싼 라벨 · 괄호 없는 라벨은 그대로 둔다", () => {
    const code = 'graph TD\n  A{{준비 (x)}} --> B{"판단 (y)"}\n  B --> C{판단}\n';
    expect(fix(code)).toBe(code);
  });

  it("flowchart 가 아니면 중괄호를 건드리지 않는다", () => {
    const code = "classDiagram\n  class Foo{\n    +run()\n  }\n  class Bar{ +go() }\n";
    expect(fix(code)).toBe(code);
  });

  it("HTML 로 바뀐 화살표를 되돌린다", async () => {
    const out = fix("graph TD\n  A --&gt; B\n  B -.-&gt; C\n  C ==&gt; D\n");
    expect(out).toBe("graph TD\n  A --> B\n  B -.-> C\n  C ==> D\n");
    expect(await parseMermaid(out)).toBeNull();
  });

  it("SubGraph 대소문자를 바로잡는다", async () => {
    const out = fix("graph TD\n  SubGraph Obs & Ops\n    A --> B\n  end\n");
    expect(out).toContain('  subgraph "Obs & Ops"');
    expect(await parseMermaid(out)).toBeNull();
  });
});

describe("subgraph 정규식 검사 — 파서가 받는 형식을 거부하지 않는다 (cycle 1786)", () => {
  // #6222: gap-pull 글이 `subgraph MainThread [Main UI Thread]` 때문에 3회 거부돼 버려짐.
  // Mermaid 문법상 `subgraph id [제목]` 은 정상이고 실제 파서도 통과시킨다.
  for (const rest of ["MainThread [Main UI Thread]", "Storage ['Local Storage']", "w1 [Web Worker]"]) {
    it(`subgraph ${rest}`, async () => {
      const code = `flowchart TD\n  subgraph ${rest}\n    A --> B\n  end\n`;
      expect(await parseMermaid(code)).toBeNull();
      expect(fixAndValidateMermaid(code).errors).toEqual([]);
    });
  }

  it("괄호·콜론이 든 제목은 여전히 오류 (실제 파서도 거부)", async () => {
    const code = "flowchart TD\n  subgraph Main (UI): x\n    A --> B\n  end\n";
    expect(await parseMermaid(code)).not.toBeNull();
  });
});

describe("flowchart 전용 정규식 검사를 다른 다이어그램에 적용하지 않는다 (cycle 1787)", () => {
  // 대괄호 안 괄호·`|...|` 안 괄호 검사가 sequenceDiagram 메시지, gantt 작업명 등 실제 파서가 받는 텍스트를 거부했다.
  const accepted = {
    "sequenceDiagram 메시지의 대괄호": "sequenceDiagram\n  A->>B: call f[x (y)]\n",
    "sequenceDiagram Note 의 대괄호": "sequenceDiagram\n  A->>B: 요청\n  Note over A: 배열 [a (b)] 확인\n",
    "sequenceDiagram 메시지의 파이프": "sequenceDiagram\n  A->>B: a | b (c) |\n",
    "gantt 작업명": "gantt\n  title 계획\n  section A\n  작업 [x (y)] :a1, 2024-01-01, 3d\n",
    "timeline 항목": "timeline\n  2024 : 출시 [v1 (beta)]\n",
    "stateDiagram 전이 라벨": "stateDiagram-v2\n  A --> B : 전이 [조건 (x)]\n",
  };
  for (const [name, code] of Object.entries(accepted)) {
    it(name, async () => {
      const { fixed, errors } = fixAndValidateMermaid(code);
      expect(await parseMermaid(fixed)).toBeNull();
      expect(errors).toEqual([]);
    });
  }

  it("flowchart 의 깨진 라벨은 여전히 거부한다", async () => {
    const code = "graph TD\n  A([시작 (x)]) --> B\n";
    expect(fixAndValidateMermaid(code).errors.length).toBeGreaterThan(0);
    expect(await parseMermaid(code)).not.toBeNull();
  });

  it("%% 지시문 뒤 flowchart 도 검사한다", () => {
    const code = "%%{init: {}}%%\nflowchart TD\n  A([시작 (x)]) --> B\n";
    expect(fixAndValidateMermaid(code).errors.length).toBeGreaterThan(0);
  });
});

describe("노드 id 와 모양 괄호 사이 공백 (cycle 1924)", () => {
  // 12-24 scout: 생성 모델이 `AgentHarness ["..."]` 형태를 재시도 3회 모두 내보내 글이 버려졌다
  it("실제 실패 블록 — 보정 전 파서 거부, 보정 후 통과", async () => {
    const code =
      'graph TD\n    subgraph Sys["System"]\n        AgentHarness ["AI Agent Harness"]\n        KVM ["KVM / Linux Kernel"]\n    end\n    AgentHarness --> KVM\n';
    expect(await parseMermaid(code)).not.toBeNull();
    expect(fix(code)).toContain('AgentHarness["AI Agent Harness"]');
    expect(await parseMermaid(fix(code))).toBeNull();
  });

  it("화살표·라벨 뒤의 노드 정의도 보정", async () => {
    const code = 'flowchart LR\n  A ("시작") -->|요청| B {"판단"}\n  B -.-> C [완료]\n';
    const out = fix(code);
    expect(out).toContain('A("시작") -->|요청| B{"판단"}');
    expect(out).toContain('B -.-> C[완료]');
    expect(await parseMermaid(out)).toBeNull();
  });

  it("subgraph id [제목]·엣지 설명 글·다른 종류는 그대로", async () => {
    const sub = 'graph TD\n  subgraph core ["Core"]\n    A\n  end\n';
    expect(fix(sub)).toBe(sub);
    const edgeText = "graph TD\n  A -- 설명 (x) --> B\n";
    expect(fix(edgeText)).toBe(edgeText);
    // 첫 구현이 `&` 뒤를 노드로 봐서 이 글자들을 `Context(Logs)` 로 붙였다 (기존 글 5편)
    const amp = 'graph TD\n  D -- Analysis & Context (Logs) --> E["Lookup & Traversal (x)"]\n  G --> H["a --> b (c)"]\n';
    expect(fix(amp)).toBe(amp);
    const seq = "sequenceDiagram\n  Alice ->> Bob: hi (x)\n";
    expect(fix(seq)).toBe(seq);
  });

  it("두 번 돌려도 같은 결과", () => {
    const code = 'graph TD\n  A ["x"] --> B ["y"]\n';
    expect(fix(fix(code))).toBe(fix(code));
  });
});
