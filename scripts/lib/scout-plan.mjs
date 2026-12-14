/**
 * scout-geeknews 매칭 → 실행 계획 (순수 로직, 부작용 없음 — 테스트 대상).
 *
 * 분리 배경 (cycle 1674 review-code): scout-geeknews.mjs 는 import 즉시 main() 이 돌아
 * 분기 로직을 테스트할 수 없었고, 그 사이 결함 3개가 숨어 있었다.
 *  1) playbook high 를 `.slice(0, 2)` 로 자른 **뒤에** article_index 를 검증 → 상위 2개 중
 *     하나가 환각 index 면 유효한 3번째 high 가 버려져 entry 1개만 생성.
 *  2) 같은 실행 안의 워커 매칭끼리는 dedup 이 없음 → 같은 기사·같은 워커 매칭 2건이나
 *     제목이 거의 같은 신규 매칭 2건이 이슈 2개로 생성 (open 백로그 dedup 은 이전 실행분만 봄).
 *  3) Step Summary 가 매칭 전체를 "워커 dispatch" 로 표시 → 재등장 코멘트·skip 건까지
 *     신규 이슈처럼 보임 (outputs 의 dispatch_count 와 불일치).
 */

import { resolveDuplicate, titleSimilarity, LEXICAL_DUP_THRESHOLD } from "./scout-dedup.mjs";

export const PLAYBOOK_HIGH_CAP = 2;

/** 1-based article_index → article. 정수 아님 / 범위 밖이면 undefined (Gemini 환각). */
export function resolveArticle(articles, index) {
  if (!Number.isInteger(index) || index < 1) return undefined;
  return articles[index - 1];
}

/**
 * @param {object[]} matches  Gemini 매칭 결과
 * @param {object[]} articles cap 적용된 기사 배열 (prompt 와 1:1)
 * @param {object[]} openIssues normalizeOpenIssues 결과
 * @returns {{
 *   playbook: {match, article}[],
 *   workers: {match, article, action: "new" | "reappear" | "in-run-dup", dup?: object}[],
 *   skipped: {match, reason: string}[],
 * }}
 */
export function planScoutActions(matches, articles, openIssues = [], { highCap = PLAYBOOK_HIGH_CAP } = {}) {
  const playbook = [];
  const workers = [];
  const skipped = [];
  const newThisRun = []; // { project_id, article_index, action_title }

  for (const match of matches ?? []) {
    const article = resolveArticle(articles, match.article_index);
    const isPlaybook = match.project_id === "playbook";

    if (isPlaybook) {
      // medium 은 쿼터 절약으로 drop (CEO plan "high 2개" 엄격) — skip 사유로 남기지 않음
      if (match.relevance !== "high") continue;
      if (!article) {
        skipped.push({ match, reason: `article_index ${match.article_index} 범위 밖 (length ${articles.length})` });
        continue;
      }
      // 유효성 검증 후 cap — 환각 index 가 유효한 후순위 high 자리를 뺏지 않게
      if (playbook.length < highCap) playbook.push({ match, article });
      continue;
    }

    if (!article) {
      skipped.push({ match, reason: `article_index ${match.article_index} 범위 밖 (length ${articles.length})` });
      continue;
    }

    const dup = resolveDuplicate(match, openIssues);
    if (dup) {
      workers.push({ match, article, action: "reappear", dup });
      continue;
    }

    const sibling = newThisRun.find(
      (n) =>
        n.project_id === match.project_id &&
        (n.article_index === match.article_index ||
          titleSimilarity(n.action_title, match.action_title) >= LEXICAL_DUP_THRESHOLD),
    );
    if (sibling) {
      workers.push({ match, article, action: "in-run-dup", dup: { action_title: sibling.action_title } });
      continue;
    }

    newThisRun.push({
      project_id: match.project_id,
      article_index: match.article_index,
      action_title: match.action_title,
    });
    workers.push({ match, article, action: "new" });
  }

  return { playbook, workers, skipped };
}

/**
 * GitHub Step Summary 마크다운. 실제로 일어난 일 (신규 이슈 / 재등장 / skip) 을 구분해 표시.
 * @param {{slug: string, topic: string}[]} entriesCreated
 * @param {ReturnType<typeof planScoutActions>} plan
 */
export function generateSummary(entriesCreated, plan) {
  const workers = plan?.workers ?? [];
  const skipped = plan?.skipped ?? [];
  const created = workers.filter((w) => w.action === "new");
  const reappeared = workers.filter((w) => w.action === "reappear");
  const inRunDup = workers.filter((w) => w.action === "in-run-dup");

  let out = "## 🔭 긱뉴스 데일리 스카우트\n\n";
  if (entriesCreated.length === 0 && workers.length === 0 && skipped.length === 0) {
    return out + "오늘은 프로젝트에 반영할 만한 기사가 없습니다.";
  }
  if (entriesCreated.length > 0) {
    out += `### playbook entries 생성 (${entriesCreated.length})\n\n`;
    for (const e of entriesCreated) out += `- \`${e.slug}\` ← ${e.topic}\n`;
    out += "\n";
  }
  if (created.length > 0) {
    out += `### 워커 신규 이슈 (${created.length})\n\n`;
    for (const { match: m } of created) out += `- ${m.project_id}: ${m.action_title} (${m.relevance})\n`;
    out += "\n";
  }
  if (reappeared.length > 0) {
    out += `### 재등장 코멘트 (${reappeared.length})\n\n`;
    for (const { match: m, dup } of reappeared) out += `- #${dup.number} ← ${m.project_id}: ${m.action_title} (${dup.via})\n`;
    out += "\n";
  }
  if (inRunDup.length > 0 || skipped.length > 0) {
    out += `### skip (${inRunDup.length + skipped.length})\n\n`;
    for (const { match: m, dup } of inRunDup) out += `- ${m.project_id}: ${m.action_title} — 같은 실행의 "${dup.action_title}" 와 중복\n`;
    for (const { match: m, reason } of skipped) out += `- ${m.project_id}: ${m.action_title} — ${reason}\n`;
  }
  return out.trimEnd() + "\n";
}
