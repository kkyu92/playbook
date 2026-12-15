import { describe, it, expect } from "vitest";
import { parseColor, toHex6, readableTextOn, TEXT_DARK, TEXT_LIGHT } from "../src/lib/color-contrast";

describe("color-contrast", () => {
  it("HEX 3·6자리와 rgb()/rgba() 를 읽는다", () => {
    expect(parseColor("#0f8")).toEqual([0, 255, 136]);
    expect(parseColor("#00FF88")).toEqual([0, 255, 136]);
    expect(parseColor("rgb(255, 153, 255)")).toEqual([255, 153, 255]);
    expect(parseColor("rgba(10, 20, 30, 0.5)")).toEqual([10, 20, 30]);
  });

  it("투명·해석 불가는 null", () => {
    expect(parseColor("rgba(0, 0, 0, 0)")).toBeNull();
    expect(parseColor("none")).toBeNull();
    expect(parseColor("")).toBeNull();
  });

  // 배경: 빌드가 `#00ff88` 을 `#0f8` 로 줄여 내보내 지식 그래프가 `#0f830` 같은 잘못된 색을 만들던 사례 (cycle 1736).
  it("toHex6 는 줄여 쓴 값을 6자리로 편다", () => {
    expect(toHex6(" #0f8 ")).toBe("#00ff88");
    expect(toHex6("#ffd700")).toBe("#ffd700");
    expect(toHex6("rgb(14, 15, 18)")).toBe("#0e0f12");
    expect(toHex6("var(--x)")).toBeNull();
  });

  it("밝은 배경엔 어두운 글자, 어두운 배경엔 밝은 글자", () => {
    // 엔트리 Mermaid 에서 가장 많이 쓰는 채움색 (#f9f 220회, #bbf 116회) 과 테마 기본 표면색.
    expect(readableTextOn("rgb(255, 153, 255)")).toBe(TEXT_DARK);
    expect(readableTextOn("#bbf")).toBe(TEXT_DARK);
    expect(readableTextOn("#ffffff")).toBe(TEXT_DARK);
    expect(readableTextOn("#1c1f25")).toBe(TEXT_LIGHT);
    expect(readableTextOn("#333")).toBe(TEXT_LIGHT);
    expect(readableTextOn("transparent")).toBeNull();
  });
});
