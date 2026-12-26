import { describe, it, expect } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import { isPromotedMarker, findUnreflected, scanSolutionCategories } from "../lib/solution-scan.mjs";

describe("solution-scan", () => {
  it("승격 marker 판정", () => {
    expect(isPromotedMarker("- **코드 게이트 승격**: ✅ 완료")).toBe(true);
    expect(isPromotedMarker("- **코드 게이트 승격**: ⏳ 대기")).toBe(false);
    expect(isPromotedMarker(null)).toBe(false);
  });

  it("README schema 값(완료)·굵게 표시 변형도 승격, 진행 중·미착수는 아님 (cycle 1942)", () => {
    expect(isPromotedMarker("- **코드 게이트 승격**: 완료")).toBe(true);
    expect(isPromotedMarker("- **코드 게이트 승격:** ✅ 완료")).toBe(true);
    expect(isPromotedMarker("코드 게이트 승격: ✅ 완료")).toBe(true);
    expect(isPromotedMarker("- **코드 게이트 승격**: 진행 중")).toBe(false);
    expect(isPromotedMarker("- **코드 게이트 승격**: 미착수")).toBe(false);
    expect(isPromotedMarker("- **코드 게이트 승격**: 완료 / 진행 중 / 미착수".replace("완료 / ", ""))).toBe(false);
    expect(isPromotedMarker("- **코드 게이트 승격**: 완료되면 ✅")).toBe(false);
    expect(isPromotedMarker("본문에서 코드 게이트 승격을 다룬다. ✅")).toBe(false);
  });

  it("다른 파일 이름의 앞부분으로만 나오면 미반영 (cycle 1942)", () => {
    const ct = "1. [x](2026-12-01-hydration-mismatch.md)\n2. 2026-12-02-b 참고";
    expect(findUnreflected(["2026-12-01-hydration.md", "2026-12-01-hydration-mismatch.md", "2026-12-02-b.md"], ct))
      .toEqual(["2026-12-01-hydration.md"]);
    expect(findUnreflected(["2026-12-01-a.md"], "x2026-12-01-a")).toEqual(["2026-12-01-a.md"]);
    expect(findUnreflected(["2026-12-01-a.md"], "[a](./2026-12-01-a.md)")).toEqual([]);
  });

  it("compiled-truth 에 파일명이 없는 솔루션만 미반영", () => {
    const ct = "| [2026-05-01-a](./2026-05-01-a.md) | ... |\n본문에서 2026-05-02-b 언급";
    expect(findUnreflected(["2026-05-01-a.md", "2026-05-02-b.md", "2026-07-06-c.md"], ct)).toEqual(["2026-07-06-c.md"]);
  });

  it("compiled-truth 없으면 미반영 판정 안 함", () => {
    expect(findUnreflected(["2026-05-01-a.md"], null)).toEqual([]);
  });

  it("디렉토리 스캔 — README/_compiled-truth 제외, 카테고리별 미반영", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sol-"));
    fs.mkdirSync(path.join(dir, "ci"));
    fs.mkdirSync(path.join(dir, "react"));
    fs.writeFileSync(path.join(dir, "README.md"), "");
    fs.writeFileSync(path.join(dir, "ci", "_compiled-truth.md"), "**코드 게이트 승격**: ✅\n2026-05-01-a");
    fs.writeFileSync(path.join(dir, "ci", "2026-05-01-a.md"), "");
    fs.writeFileSync(path.join(dir, "ci", "2026-07-06-new.md"), "");
    fs.writeFileSync(path.join(dir, "react", "2026-05-07-x.md"), "");
    const cats = scanSolutionCategories(dir);
    const ci = cats.find((c) => c.name === "ci");
    expect(ci).toMatchObject({ count: 2, promoted: true, hasCompiledTruth: true, unreflected: ["2026-07-06-new.md"] });
    expect(cats.find((c) => c.name === "react")).toMatchObject({ count: 1, hasCompiledTruth: false, unreflected: [] });
    expect(scanSolutionCategories(path.join(dir, "nope"))).toBeNull();
  });
});
