/**
 * 회귀 테스트: LLM 생성 본문 구조 결함 탐지/정규화 (cycle 1632).
 *   - detectCollapsedBody: 개행 전부 소실 (2026-05~11 scout/gap-pull 12건)
 *   - normalizeNestedHeadings: `### ## 트레이드오프` / `**## X**` (19건)
 */
import { describe, it, expect } from "vitest";
import { detectCollapsedBody, normalizeNestedHeadings } from "../lib/mdx-validate.mjs";

describe("detectCollapsedBody", () => {
  it("정상 본문은 null", () => {
    const body = "도입 문단.\n\n## 개념\n\n설명.\n\n```bash\necho '## not heading'\n```\n\n### 세부\n\n- [ ] 체크";
    expect(detectCollapsedBody(body)).toBeNull();
  });

  it("헤딩이 문장 뒤에 붙은 한 줄 본문 탐지", () => {
    const body = "에이전트는 중요합니다.## 자기 수정메커니즘 설명입니다.### 오류 감지재시도합니다.## 트레이드오프장단점.";
    expect(detectCollapsedBody(body)).toMatch(/줄바꿈 소실/);
  });

  it("인라인 코드 안 ## 은 무시", () => {
    const body = "설명 `a## b` 와 `c### d` 예시.\n\n## 섹션\n\n본문.";
    expect(detectCollapsedBody(body)).toBeNull();
  });

  it("중첩 헤딩 / 볼드 헤딩은 collapsed 로 오탐하지 않음", () => {
    const body = "문단.\n\n### ## 트레이드오프\n\n내용.\n\n**## 실전 체크리스트**\n\n- [ ] x";
    expect(detectCollapsedBody(body)).toBeNull();
  });
});

describe("normalizeNestedHeadings", () => {
  it("`### ## X` → `## X`, `**## X**` → `## X`", () => {
    const { fixed, count } = normalizeNestedHeadings("a\n### ## 트레이드오프\nb\n**## 실전 체크리스트**\nc");
    expect(count).toBe(2);
    expect(fixed).toBe("a\n## 트레이드오프\nb\n## 실전 체크리스트\nc");
  });

  it("코드 블록 안은 보존", () => {
    const body = "```md\n### ## keep\n```\n### ## fix";
    const { fixed, count } = normalizeNestedHeadings(body);
    expect(count).toBe(1);
    expect(fixed).toBe("```md\n### ## keep\n```\n## fix");
  });

  it("정상 헤딩은 변경 없음", () => {
    const body = "## A\n### B\n**굵게** 문장";
    expect(normalizeNestedHeadings(body)).toEqual({ fixed: body, count: 0 });
  });
});
