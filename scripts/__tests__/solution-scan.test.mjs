import { describe, it, expect, onTestFinished } from "vitest";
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
    const ct = "1. [x](2026-12-01-hydration-mismatch.md)\n2. [b](2026-12-02-b.md)";
    expect(findUnreflected(["2026-12-01-hydration.md", "2026-12-01-hydration-mismatch.md", "2026-12-02-b.md"], ct))
      .toEqual(["2026-12-01-hydration.md"]);
    expect(findUnreflected(["2026-12-01-a.md"], "[a](x2026-12-01-a.md)")).toEqual(["2026-12-01-a.md"]);
    expect(findUnreflected(["2026-12-01-a.md"], "[a](./2026-12-01-a.md)")).toEqual([]);
  });

  it("링크로 걸린 솔루션만 반영 — 본문에 이름만 나오면 미반영 (cycle 1979)", () => {
    // cycle 1979: #21 이 표 행 끝에 `2026-12-24-worker-registry-...` 로 이름만 있고 개별 목록에서 빠졌는데
    // 이름 언급만 보던 검사는 통과시켰다 (12-23 에도 같은 식으로 #19 목록 누락)
    const ct = "| [2026-05-01-a](./2026-05-01-a.md) | ... |\n| 2 | ... | `2026-05-02-b` |";
    expect(findUnreflected(["2026-05-01-a.md", "2026-05-02-b.md", "2026-07-06-c.md"], ct))
      .toEqual(["2026-05-02-b.md", "2026-07-06-c.md"]);
    expect(findUnreflected(["2026-05-02-b.md"], "1. [b](2026-05-02-b.md) — 설명")).toEqual([]);
  });

  it("compiled-truth 없으면 미반영 판정 안 함", () => {
    expect(findUnreflected(["2026-05-01-a.md"], null)).toEqual([]);
  });

  it("디렉토리 스캔 — README/_compiled-truth 제외, 카테고리별 미반영", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sol-"));
    onTestFinished(() => fs.rmSync(dir, { recursive: true, force: true }));
    fs.mkdirSync(path.join(dir, "ci"));
    fs.mkdirSync(path.join(dir, "react"));
    fs.writeFileSync(path.join(dir, "README.md"), "");
    fs.writeFileSync(path.join(dir, "ci", "_compiled-truth.md"), "**코드 게이트 승격**: ✅\n1. [a](2026-05-01-a.md)");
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
