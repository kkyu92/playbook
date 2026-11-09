import { describe, it, expect } from "vitest";
// .mjs 단일 원천 — JS file
import {
  classifyMonitoringSignature,
  triageInbound,
  MONITORING_PATTERNS,
} from "../scripts/lib/monitoring-check.mjs";

describe("classifyMonitoringSignature — compiled-truth 분류표 정합", () => {
  it("402 DEPLOYMENT_DISABLED → reference-close", () => {
    const r = classifyMonitoringSignature(
      "status=402 body=Payment required\n\nDEPLOYMENT_DISABLED",
    );
    expect(r?.id).toBe("vercel-402-deployment-disabled");
    expect(r?.action).toBe("reference-close");
  });

  it("TypeError: fetch failed → reference-comment (미해결 지속형)", () => {
    const r = classifyMonitoringSignature(
      'health.leagues select failed: TypeError: fetch failed',
    );
    expect(r?.id).toBe("health-query-fetch-failed");
    expect(r?.action).toBe("reference-comment");
  });

  it("게이트웨이 HTML blip → reference-close", () => {
    const r = classifyMonitoringSignature(
      "select failed: <!DOCTYPE html><html>502 Bad Gateway</html>",
    );
    expect(r?.id).toBe("gateway-html-blip");
  });

  it("402 가 fetch failed 와 동반 fan-out 시 플랫폼 패턴 우선", () => {
    const r = classifyMonitoringSignature(
      "DEPLOYMENT_DISABLED ... TypeError: fetch failed",
    );
    expect(r?.id).toBe("vercel-402-deployment-disabled");
  });

  it("미지 시그니처 / 빈 입력 → null (신규 조사)", () => {
    expect(classifyMonitoringSignature("totally new error")).toBeNull();
    expect(classifyMonitoringSignature("")).toBeNull();
  });

  it("각 패턴 solution 경로는 docs/solutions/monitoring/ 아래", () => {
    for (const p of MONITORING_PATTERNS) {
      expect(p.solution.startsWith("docs/solutions/monitoring/")).toBe(true);
    }
  });
});

describe("triageInbound — 일괄 분류", () => {
  it("classified / unknown 분리", () => {
    const { classified, unknown } = triageInbound([
      { number: 1, body: "DEPLOYMENT_DISABLED" },
      { number: 2, body: "something else" },
    ]);
    expect(classified.map((c) => c.number)).toEqual([1]);
    expect(unknown.map((u) => u.number)).toEqual([2]);
  });
});
