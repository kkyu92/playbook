import { describe, it, expect } from "vitest";
import { findUnsourcedIdentifiers } from "../lib/unsourced-identifiers.mjs";

describe("findUnsourcedIdentifiers", () => {
  it("원문에 없는 CVE 를 잡는다 (cycle 1646 실사례)", () => {
    const payload = {
      title: "CVE-2026-111943: 침해된 중간 CA",
      description: "영향 분석",
      body: "CVE-2026-111943 은 신뢰 체인을 흔든다",
    };
    expect(findUnsourcedIdentifiers(payload, "긱뉴스: 중간 CA 침해 사고")).toEqual(["CVE-2026-111943"]);
  });

  it("원문에 있는 식별자는 통과 (대소문자 무시)", () => {
    const payload = { title: "t", description: "d", body: "cve-2025-12345 패치" };
    expect(findUnsourcedIdentifiers(payload, "요약: CVE-2025-12345 공개")).toEqual([]);
  });

  it("코드 블록 안 예시 식별자는 제외", () => {
    const payload = { title: "t", description: "d", body: '```prolog\nis_vulnerable("CVE-2023-1234", "app").\n```\n본문' };
    expect(findUnsourcedIdentifiers(payload, "")).toEqual([]);
  });

  it("GHSA 도 검사하고 중복은 하나로", () => {
    const payload = { title: "GHSA-abcd-1234-wxyz", description: "", body: "GHSA-abcd-1234-wxyz 재언급" };
    expect(findUnsourcedIdentifiers(payload, "")).toEqual(["GHSA-ABCD-1234-WXYZ"]);
  });

  it("식별자 없으면 빈 배열", () => {
    expect(findUnsourcedIdentifiers({ title: "x", description: "y", body: "z" }, "")).toEqual([]);
  });
});
