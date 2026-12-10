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

import { findUnsourcedClaims } from "../lib/unsourced-identifiers.mjs";

describe("findUnsourcedClaims", () => {
  it("원문에 없는 모델 버전명과 수치를 잡는다 (cycle 1649 실사례)", () => {
    const payload = {
      title: "Claude Fable 5.2 & Mythos 5.2 — LLM 하네스 성능 및 추론 강화",
      description: "출력 속도를 최대 30% 향상시키는 전략.",
    };
    expect(findUnsourcedClaims(payload, "긱뉴스: Claude Fable 5.2 공개")).toEqual(["Mythos 5.2", "30%"]);
  });

  it("공백·하이픈·대소문자 차이는 같은 것으로 본다", () => {
    const payload = { title: "GPT 5.6 비교", description: "비용 $1,200 절감, 정확도 12.5 %" };
    expect(findUnsourcedClaims(payload, "gpt-5.6 출시, 월 $1200 절감, 정확도 12.5% 상승")).toEqual([]);
  });

  it("본문 수치는 검사하지 않는다", () => {
    const payload = { title: "캐시 전략", description: "요약", body: "히트율 95% 예시, Redis 7.2" };
    expect(findUnsourcedClaims(payload, "")).toEqual([]);
  });

  it("하이픈 버전명과 달러 금액도 잡는다", () => {
    const payload = { title: "GLM-5 도입기", description: "월 $500 비용" };
    expect(findUnsourcedClaims(payload, "오픈 모델 도입")).toEqual(["GLM-5", "$500"]);
  });

  it("CVE 는 다른 검사 담당이라 제외", () => {
    expect(findUnsourcedClaims({ title: "CVE-2026-1234 분석", description: "" }, "")).toEqual([]);
  });
});
