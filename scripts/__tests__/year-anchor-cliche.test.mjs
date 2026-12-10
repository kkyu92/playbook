import { describe, it, expect } from "vitest";
import { stripYearAnchorCliche } from "../lib/year-anchor-cliche.mjs";

describe("stripYearAnchorCliche", () => {
  it("문장 앞 '2026년 현재,' 를 '최근' 으로 (cycle 1648 실사례)", () => {
    const { fixed, count } = stripYearAnchorCliche("2026년 현재, CoT 패턴은 더욱 정교하게 발전하고 있습니다.");
    expect(fixed).toBe("최근 CoT 패턴은 더욱 정교하게 발전하고 있습니다.");
    expect(count).toBe(1);
  });

  it("'현재에는' / '현재의' / 쉼표 없는 형태", () => {
    expect(stripYearAnchorCliche("있었으나, 2026년 현재에는 숨겨진").fixed).toBe("있었으나, 최근에는 숨겨진");
    expect(stripYearAnchorCliche("2027년 현재의 AI 에이전트").fixed).toBe("최근의 AI 에이전트");
    expect(stripYearAnchorCliche("2026년 현재에도 심각한 위협").fixed).toBe("지금도 심각한 위협");
    expect(stripYearAnchorCliche("특히 2026년 현재 RAG 는").fixed).toBe("특히 최근 RAG 는");
  });

  it("'현재까지' 처럼 다른 말과 붙은 경우는 그대로", () => {
    const src = "2026년 현재까지 누적된 사례";
    expect(stripYearAnchorCliche(src)).toEqual({ fixed: src, count: 0 });
  });

  it("코드 블록·인라인 코드 안은 건드리지 않는다", () => {
    const src = "```md\n2026년 현재, 예시\n```\n`2026년 현재, x` 그리고 2026년 현재, 본문";
    const { fixed, count } = stripYearAnchorCliche(src);
    expect(fixed).toBe("```md\n2026년 현재, 예시\n```\n`2026년 현재, x` 그리고 최근 본문");
    expect(count).toBe(1);
  });

  it("해당 표현이 없으면 변화 없음", () => {
    expect(stripYearAnchorCliche("2026-12-10 사건 보고")).toEqual({ fixed: "2026-12-10 사건 보고", count: 0 });
  });
});
