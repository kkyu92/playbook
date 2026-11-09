// monitoring 카테고리 solution 승격 — warning-only detector (cycle 1610)
//
// docs/solutions/monitoring/_compiled-truth.md 의 "에러 시그니처 즉시 분류표"를
// 코드로 박제. inbound incident/raw 본문을 받아 알려진 패턴이면 참조할 solution
// 문서와 권장 대응을 반환한다. 분류 실패(null)일 때만 신규 조사 비용을 지불.
//
// warning-only: 자동 close/comment 는 하지 않음 — triage 세션이 결과를 보고 결정.

const SOLUTIONS_DIR = "docs/solutions/monitoring";

export const MONITORING_PATTERNS = [
  {
    id: "vercel-402-deployment-disabled",
    solution: `${SOLUTIONS_DIR}/2026-10-27-moneyball-vercel-deployment-disabled-payment-required.md`,
    action: "reference-close", // R6 사용자 결제 영역 — 참조 close + TODOS P0 유지
    test: (text) =>
      /DEPLOYMENT_DISABLED/i.test(text) || /Payment required/i.test(text),
  },
  {
    id: "health-query-fetch-failed",
    solution: `${SOLUTIONS_DIR}/2026-10-14-moneyball-health-api-sustained-fetch-failed-supabase.md`,
    action: "reference-comment", // 미해결 지속형 — close 하지 않음
    test: (text) => /TypeError: fetch failed/i.test(text),
  },
  {
    id: "gateway-html-blip",
    solution: `${SOLUTIONS_DIR}/2026-07-23-supabase-cloudflare-gateway-timeout-sentry-noise.md`,
    action: "reference-close", // 자연 해소형 외부 인프라 blip
    test: (text) =>
      /select failed:/i.test(text) && /<!DOCTYPE html>|<html/i.test(text),
  },
];

/**
 * inbound incident/raw 본문을 알려진 monitoring 패턴으로 분류.
 *
 * 분류 우선순위는 MONITORING_PATTERNS 선언 순서 (402 > fetch failed > HTML blip)
 * — 402 차단 중에는 fetch 류 에러가 동반 fan-out 되므로 플랫폼 레벨 패턴 우선.
 *
 * @param {string} text - issue body 또는 raw 본문
 * @returns {{id: string, solution: string, action: string}|null} 매칭 패턴 또는 null(신규 조사 필요)
 */
export function classifyMonitoringSignature(text) {
  if (!text) return null;
  for (const { id, solution, action, test } of MONITORING_PATTERNS) {
    if (test(text)) return { id, solution, action };
  }
  return null;
}

/**
 * 여러 inbound 본문을 한 번에 분류 — triage 사이클용 요약.
 *
 * @param {Array<{number?: number, body: string}>} items
 * @returns {{classified: Array<{number?: number, id: string, solution: string, action: string}>, unknown: Array<{number?: number}>}}
 */
export function triageInbound(items) {
  const classified = [];
  const unknown = [];
  for (const item of items ?? []) {
    const match = classifyMonitoringSignature(item.body);
    if (match) classified.push({ number: item.number, ...match });
    else unknown.push({ number: item.number });
  }
  return { classified, unknown };
}
