/**
 * scout-geeknews 피드백 루프 — 이미 열린 scout-idea 이슈와 같은 테마면 신규 이슈 대신 재등장 코멘트.
 *
 * 배경 (cycle 1627): scout 생성기가 자기 출력(open 백로그)을 전혀 참조하지 않아
 * 2026-10-26 ~ 12-10 사이 open scout-idea 68건 누적 — self-hosted runner 보안 10건+,
 * Claude 콘텐츠 품질/프롬프트 15건+, PII 스크러빙 5건 등 같은 테마의 변주가 매일 새 이슈로 생성.
 *
 * 2단 판정:
 *  1) LLM `duplicate_of` — 프롬프트에 같은 워커의 open 이슈 목록을 주고 의미 중복이면 번호 지정.
 *     한/영 혼용 제목("셀프 호스팅 러너" vs "Self-hosted runner") 은 lexical 로 못 잡으므로 이것이 주 경로.
 *     환각 방어: 번호가 같은 워커의 open 목록에 실제로 있어야만 채택.
 *  2) lexical fallback — 문자 bigram Jaccard ≥ LEXICAL_DUP_THRESHOLD.
 *     임계값 근거 (2026-12-10 open 68건 동일 워커 pair 실측): 명백한 중복 쌍
 *     (#6023 vs #5992 "Self-hosted runner 및 OAuth 토큰 …") = 0.66, 그 다음 최고값 0.50 은
 *     같은 테마지만 다른 액션. 0.6 = 거의-동일 제목만 잡는 보수적 최후 방어선.
 */

export const LEXICAL_DUP_THRESHOLD = 0.6;

const TITLE_PREFIX_RE = /^🔭\s*\[Scout\/[^\]]+\]\s*/u;

export function stripScoutPrefix(title) {
  return String(title ?? "").replace(TITLE_PREFIX_RE, "").trim();
}

function bigrams(s) {
  const x = String(s ?? "").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
  const set = new Set();
  for (let i = 0; i < x.length - 1; i++) set.add(x.slice(i, i + 2));
  return set;
}

export function titleSimilarity(a, b) {
  const A = bigrams(stripScoutPrefix(a));
  const B = bigrams(stripScoutPrefix(b));
  if (A.size === 0 || B.size === 0) return 0;
  let inter = 0;
  for (const g of A) if (B.has(g)) inter++;
  return inter / (A.size + B.size - inter);
}

/** gh issue list --json number,title,labels 결과 → { number, title, worker } 정규화 */
export function normalizeOpenIssues(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((i) => {
      const workerLabel = (i.labels ?? [])
        .map((l) => (typeof l === "string" ? l : l?.name))
        .find((n) => typeof n === "string" && n.startsWith("worker/"));
      return {
        number: i.number,
        title: stripScoutPrefix(i.title),
        worker: workerLabel ? workerLabel.slice("worker/".length) : null,
      };
    })
    .filter((i) => Number.isInteger(i.number) && i.worker);
}

/**
 * match 가 기존 open 이슈의 중복이면 { number, via } 반환, 아니면 null.
 * @param {{project_id: string, action_title: string, duplicate_of?: number}} match
 * @param {{number: number, title: string, worker: string}[]} openIssues
 */
export function resolveDuplicate(match, openIssues, threshold = LEXICAL_DUP_THRESHOLD) {
  const sameWorker = openIssues.filter((i) => i.worker === match.project_id);
  if (sameWorker.length === 0) return null;

  const llmPick = Number(match.duplicate_of);
  if (Number.isInteger(llmPick) && llmPick > 0) {
    const hit = sameWorker.find((i) => i.number === llmPick);
    if (hit) return { number: hit.number, via: "llm" };
    // 다른 워커 번호이거나 환각 → 무시하고 lexical 로 진행
  }

  let best = null;
  for (const i of sameWorker) {
    const s = titleSimilarity(match.action_title, i.title);
    if (s >= threshold && (!best || s > best.score)) best = { number: i.number, score: s };
  }
  return best ? { number: best.number, via: "lexical", score: best.score } : null;
}

/**
 * 프롬프트에 넣을 워커별 open 백로그 목록 (gh 기본 정렬 = 최신순).
 * maxPerWorker 는 프롬프트 길이 안전판일 뿐 (제목 ~40자 × 100 ≈ 4KB) — dedup 이 작동하면
 * 백로그 자체가 더 늘지 않으므로 실질 제약 아님. 초과분(오래된 이슈)은 lexical fallback 만 적용.
 */
export function formatBacklogForPrompt(openIssues, maxPerWorker = 100) {
  const byWorker = new Map();
  for (const i of openIssues) {
    if (!byWorker.has(i.worker)) byWorker.set(i.worker, []);
    byWorker.get(i.worker).push(i);
  }
  if (byWorker.size === 0) return "(없음)";
  return [...byWorker.entries()]
    .map(([w, list]) => {
      const lines = list.slice(0, maxPerWorker).map((i) => `- #${i.number} ${i.title}`);
      return `### ${w}\n${lines.join("\n")}`;
    })
    .join("\n\n");
}
