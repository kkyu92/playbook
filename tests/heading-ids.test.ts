import { describe, expect, it } from "vitest";
import { headingIds } from "@/lib/heading-ids";

describe("headingIds", () => {
  it("제목을 앵커로 바꾼다", () => {
    expect(headingIds(["차원 재정의 trigger", "요소 1: PID 전환"])).toEqual(["차원-재정의-trigger", "요소-1-pid-전환"]);
  });

  it("같은 제목이 반복되면 두 번째부터 번호를 붙인다 (첫 번째 앵커는 그대로)", () => {
    expect(headingIds(["원인", "수정", "원인", "원인"])).toEqual(["원인", "수정", "원인-2", "원인-3"]);
  });

  it("번호를 붙인 결과가 다른 제목과 겹치지 않는다", () => {
    const ids = headingIds(["원인", "원인", "원인 2"]);
    expect(new Set(ids).size).toBe(3);
  });

  it("글자가 모두 걸러져도 빈 앵커를 만들지 않는다", () => {
    const ids = headingIds(["🚀", "→"]);
    expect(ids.every(Boolean)).toBe(true);
    expect(new Set(ids).size).toBe(2);
  });
});

describe("headingIds — scripts/lib/body-links.mjs 사본과 같은 결과 (lint 앵커 검사가 화면과 어긋나지 않게)", () => {
  it("같은 입력에 같은 id", async () => {
    const { headingIds: scriptIds } = await import("../scripts/lib/body-links.mjs");
    const texts = ["차원 재정의 trigger", "self-hosted_runner", "원인", "원인", "원인 2", "🚀", "Café № 1", "  앞뒤 공백 ", "A\nB"];
    expect(scriptIds(texts)).toEqual(headingIds(texts));
  });
});
