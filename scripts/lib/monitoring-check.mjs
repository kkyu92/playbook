// monitoring 카테고리 solution 승격 — warning-only detector (cycle 1610)
//
// docs/solutions/monitoring/_compiled-truth.md 의 "에러 시그니처 즉시 분류표"를
// 코드로 박제. inbound incident/raw 본문을 받아 알려진 패턴이면 참조할 solution
// 문서와 권장 대응을 반환한다. 분류 실패(null)일 때만 신규 조사 비용을 지불.
//
// warning-only: 자동 close/comment 는 하지 않음 — triage 세션이 결과를 보고 결정.
//
// action 종류:
//   reference-close   — solution 참조 코멘트 후 close (닫아도 같은 fingerprint 가 재생성되지 않는 경우)
//   reference-comment — 참조 코멘트만, close X (미해결 지속형)
//   track-open        — close 금지. fingerprint 별 1건을 `blocked-external` 라벨로 열어두고 해소
//                       조건(예: /api/health 200) 충족 시에만 close. auto-ingest dedup 은 *열린*
//                       이슈만 매칭하므로 닫으면 다음 실패가 새 이슈를 만든다 (cycle 1660 정책,
//                       cycle 1683: cycle 1655 가 reference-close 권고대로 닫아 #6196→#6208 재생성).

const SOLUTIONS_DIR = "docs/solutions/monitoring";

export const MONITORING_PATTERNS = [
  {
    id: "vercel-402-deployment-disabled",
    solution: `${SOLUTIONS_DIR}/2026-10-27-moneyball-vercel-deployment-disabled-payment-required.md`,
    action: "track-open", // R6 사용자 결제 영역 — 추적 이슈 열어둠 + TODOS P0 유지 (cycle 1660)
    test: (text) =>
      /DEPLOYMENT_DISABLED/i.test(text) || /Payment required/i.test(text),
  },
  {
    // cycle 1625: 402 해소 후 후속 phase — prod 가 차단 전 마지막 성공 배포(48effc5,
    // 2026-10-26)에 고정된 채 신규 배포가 생성 즉시(0초) failure. 빌드 로그 없음.
    id: "vercel-deploy-instant-fail-stale-prod",
    solution: `${SOLUTIONS_DIR}/2026-12-10-moneyball-vercel-deploy-instant-fail-stale-prod.md`,
    action: "reference-close", // R6 — Vercel 대시보드/inspect 로그는 사용자 인증 영역
    test: (text) => /\*\*Fingerprint:\*\*\s*`vercel-deploy-[0-9a-f]{7,}`/i.test(text),
  },
  {
    // cycle 1786: 워커 token-monitor 가 "weekly limit|usage limit" 만 한도로 보고 나머지는
    // critical "재로그인 하라" 로 보냄. CLI 문구가 "You've hit your Fable limit" 처럼 모델
    // 이름을 넣으면서 한도가 인증 만료로 오분류됨 (#4725/#5883/#5902/#6220 반복 close).
    // 재로그인은 소용없고 문구의 reset 시각이 지나면 저절로 풀린다.
    // cycle 1790: "You've reached your Fable 5 limit" (11/19~21, 3건) 도 같은 한도 — hit 만 보면 놓침.
    id: "claude-cli-usage-limit",
    solution: `${SOLUTIONS_DIR}/2026-12-19-claude-cli-usage-limit-misclassified-as-auth.md`,
    action: "reference-close",
    test: (text) =>
      /(?:hit|reached) your (?:[\w.-]+ ){0,3}limit/i.test(text) ||
      /weekly limit|usage limit/i.test(text),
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

// inbound issue body 는 에러 원문 없이 fingerprint 메타만 담김 (cycle 1611 dogfood:
// 실전 inbound 14건 전부 시그니처 분류 miss). fingerprint 기반 2차 분류 경로.
//
// fan-out 휴리스틱 (solution doc 룰 코드화): 아래 fingerprint 들이 한 batch 에
// 3종+ 동시 존재하면 개별 코드 버그가 아니라 플랫폼 레벨(배포/결제) 장애.
export const FANOUT_FINGERPRINTS = new Set([
  "health-alert-failure",
  "runtime-error-alert-failure",
  "deploy-drift-alert-failure",
  "heartbeat-stale-failure",
  "mlb-schedule-status-backfill-failure", // prod API 의존 — 402 시 동반 실패 (journal 094)
]);

const FANOUT_402 = MONITORING_PATTERNS.find(
  (p) => p.id === "vercel-402-deployment-disabled",
);
const FANOUT_STALE = MONITORING_PATTERNS.find(
  (p) => p.id === "vercel-deploy-instant-fail-stale-prod",
);

/**
 * inbound issue body 에서 `**Fingerprint:** \`xxx\`` 메타 추출.
 *
 * @param {string} text
 * @returns {string|null}
 */
export function extractFingerprint(text) {
  const m = /\*\*Fingerprint:\*\*\s*`([\w-]+)`/.exec(text ?? "");
  return m ? m[1] : null;
}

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
 * 1차: body 에러 시그니처 (classifyMonitoringSignature).
 * 2차: fingerprint fan-out 휴리스틱 — batch 안에 FANOUT_FINGERPRINTS 가
 * 3종+ 동시 존재 (또는 opts.live402 로 실시간 402 확인됨) 시 해당 fingerprint
 * 건들을 플랫폼 family 로 분류. basis 필드로 분류 근거 구분.
 *
 * family 귀속 (cycle 1625): 402 해소 후에도 4종 cron 은 deploy drift 로 계속
 * 실패한다. live402 가 명시적으로 false 이거나 batch 에 vercel-deploy-* 실패가
 * 섞여 있으면 402 가 아니라 stale-prod family 로 귀속 — 해소된 원인을 계속
 * 참조하는 오분류 방지.
 *
 * @param {Array<{number?: number, body: string}>} items
 * @param {{live402?: boolean}} [opts] - live402: 세션이 curl 로 402 직접 확인(true) / 200 확인(false)
 * @returns {{classified: Array<{number?: number, id: string, solution: string, action: string, basis: string}>, unknown: Array<{number?: number}>}}
 */
export function triageInbound(items, opts = {}) {
  const classified = [];
  const pending = [];
  for (const item of items ?? []) {
    const match = classifyMonitoringSignature(item.body);
    if (match) classified.push({ number: item.number, ...match, basis: "signature" });
    else pending.push(item);
  }

  const unknown = [];
  const distinctFanout = new Set(
    pending
      .map((item) => extractFingerprint(item.body))
      .filter((fp) => fp && FANOUT_FINGERPRINTS.has(fp)),
  );
  const deployFailSeen = classified.some((c) => c.id === FANOUT_STALE?.id);
  const fanoutConfirmed =
    opts.live402 === true || deployFailSeen || distinctFanout.size >= 3;
  const fanoutPattern =
    opts.live402 === true
      ? FANOUT_402
      : opts.live402 === false || deployFailSeen
        ? FANOUT_STALE
        : FANOUT_402;

  for (const item of pending) {
    const fp = extractFingerprint(item.body);
    if (fanoutConfirmed && fp && FANOUT_FINGERPRINTS.has(fp) && fanoutPattern) {
      // FANOUT_FINGERPRINTS 는 고정 fingerprint 로 3시간마다 재발하는 cron — family 와 무관하게
      // 닫으면 재생성되므로 track-open (cycle 1683).
      const { id, solution } = fanoutPattern;
      classified.push({ number: item.number, id, solution, action: "track-open", basis: "fingerprint-fanout" });
    } else {
      unknown.push({ number: item.number });
    }
  }
  return { classified, unknown };
}
