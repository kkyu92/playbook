/**
 * scout-geeknews 피드백 루프 2 — 기각된 scout-idea 의 사유를 다음 매칭 프롬프트에 되먹임.
 *
 * 배경 (cycle 1706): cycle 1627 의 dedup 은 "열린 백로그" 만 참조해서, 닫힌(기각) 이슈에서
 * 배운 것은 생성기에 전혀 돌아가지 않았다. dedup 적용 이후(2026-12-10~) 새로 생성된 워커
 * scout-idea 7건 중 종결 5건이 전부 not planned — 사유는 매번 같은 부류:
 *   - 대상 환경 불일치 (Linux 서버 튜닝 기사를 macOS runner / Vercel 워커에 매칭)
 *   - 일반론 (기사에 없는 "점검/규칙 적용" 액션을 지어냄)
 *   - 적용 대상 없음 (워커에 해당 구성요소 자체가 없음)
 * triage 사이클이 코멘트로 남긴 사유가 곧 정답 라벨이므로 그대로 프롬프트 예시로 쓴다.
 *
 * "Duplicate of #N" 로 닫힌 이슈는 제외 — 테마 통합이지 기각이 아니고, 중복은 dedup 경로가 담당.
 * 보류("다시 생성되면 재검토", carry-over) 와 일괄 종료 문구도 제외 — 개별 기각 판정만 남긴다.
 */

const TITLE_PREFIX_RE = /^🔭\s*\[Scout\/[^\]]+\]\s*/u;
// triage 코멘트 머리말: "cycle 1659 worker-incident-triage — 사유..."
const TRIAGE_PREFIX_RE = /^cycle\s+\d+\s+[\w-]+\s*[—–-]\s*/u;
const DUPLICATE_RE = /^duplicate of\b/i;
// "나중에 다시 본다" 는 보류지 기각이 아님 — 프롬프트에 넣으면 재등장 자체를 막아버린다.
// 실측 (2026-12-15, not planned 68건): "보관 종료 (사용자 선별) … 다시 생성되면 재검토" 일괄 종료 29건,
// "carry-over → TODOS … 재triage" 2건이 여기에 해당.
const DEFERRAL_RE = /재검토|재\s*triage|carry-over/i;

// 사유 한 줄 상한. 실측(2026-12 기각 5건) 사유 길이 100~150자 — 핵심 판정("대상 환경 불일치.")은
// 첫 문장에 있고 뒤는 근거라, 잘려도 분류 신호는 남는다.
export const REASON_MAX_CHARS = 200;

function labelNames(issue) {
  return (issue.labels ?? []).map((l) => (typeof l === "string" ? l : l?.name)).filter(Boolean);
}

/** 마지막 코멘트에서 기각 사유 한 줄 추출. 사유로 쓸 수 없으면 null. */
export function extractRejectionReason(comments) {
  if (!Array.isArray(comments) || comments.length === 0) return null;
  const last = String(comments[comments.length - 1]?.body ?? "").trim();
  if (!last || DUPLICATE_RE.test(last) || DEFERRAL_RE.test(last)) return null;
  const flat = last.replace(TRIAGE_PREFIX_RE, "").replace(/\s+/g, " ").trim();
  if (!flat) return null;
  return flat.length > REASON_MAX_CHARS ? `${flat.slice(0, REASON_MAX_CHARS - 1)}…` : flat;
}

/**
 * gh issue list --state closed --json number,title,labels,stateReason,closedAt,comments 결과
 * → 사유가 있는 기각 건만 { number, title, worker, reason, closedAt } (최근 종결 순).
 */
export function normalizeRejectedIssues(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((i) => String(i.stateReason ?? "").toUpperCase() === "NOT_PLANNED")
    .map((i) => {
      const worker = labelNames(i).find((n) => n.startsWith("worker/"));
      return {
        number: i.number,
        title: String(i.title ?? "").replace(TITLE_PREFIX_RE, "").trim(),
        worker: worker ? worker.slice("worker/".length) : null,
        reason: extractRejectionReason(i.comments),
        closedAt: String(i.closedAt ?? ""),
      };
    })
    .filter((i) => Number.isInteger(i.number) && i.worker && i.reason && i.title)
    // 여러 이슈에 글자 그대로 같은 사유 = 일괄 종료 문구. 개별 판정이 아니라 배울 게 없다.
    .filter((i, _, all) => all.filter((o) => o.reason === i.reason).length === 1)
    .sort((a, b) => b.closedAt.localeCompare(a.closedAt));
}

/**
 * 프롬프트용 워커별 기각 사례.
 * maxPerWorker 는 프롬프트 길이 안전판 (줄당 ≤ ~260자 × 20 × 워커 2 ≈ 10KB) — 최근 것부터 남긴다.
 * 오래된 사유는 워커 환경이 바뀌면 틀릴 수 있어 최신 우선이 맞다.
 */
export function formatRejectionsForPrompt(rejected, maxPerWorker = 20) {
  const byWorker = new Map();
  for (const r of rejected) {
    if (!byWorker.has(r.worker)) byWorker.set(r.worker, []);
    byWorker.get(r.worker).push(r);
  }
  if (byWorker.size === 0) return "(없음)";
  return [...byWorker.entries()]
    .map(([w, list]) => {
      const lines = list.slice(0, maxPerWorker).map((r) => `- "${r.title}" → 기각: ${r.reason}`);
      return `### ${w}\n${lines.join("\n")}`;
    })
    .join("\n\n");
}
