// 워커 lesson 유입이 멈춘 것 찾기 — find-silent-inflow.mjs 가 사용.
//
// 배경 (cycle 1922~1923): moneyball 이 하루 몇 건씩 보내던 worker-lesson 이 2026-12-10 이후 0건이었는데
// 15일 동안 아무도 몰랐다. 들어온 것을 처리하는 검사(payload-validator·auto-ingest)는 모두 정상이었다 —
// 입력이 0이면 처리 검사는 알릴 게 없다. 워크플로 실행 이력(find-failing-workflows)으로도 못 본다:
// auto-ingest 는 incident 로 계속 돌고 있어서 "실행 멈춤" 이 아니다.

const DAY = 86_400_000;

/** raw-sources 파일 앞머리(frontmatter)에서 date·source·type. 앞머리가 없으면 null. */
export function parseRawFrontmatter(text) {
  const m = text.match(/^---\n([\s\S]*?)\n---/);
  if (!m) return null;
  const field = (k) => m[1].match(new RegExp(`^${k}:\\s*"?([^"\\n]*)"?\\s*$`, "m"))?.[1];
  return { date: field("date"), source: field("source"), type: field("type") };
}

/** 워커별로 lesson 이 들어온 날짜(중복 제거, 오름차순). */
export function lessonDaysBySource(records) {
  const bySource = new Map();
  for (const r of records) {
    if (r?.type !== "worker-lesson" || !r.source || !/^\d{4}-\d{2}-\d{2}$/.test(r.date ?? "")) continue;
    if (!bySource.has(r.source)) bySource.set(r.source, new Set());
    bySource.get(r.source).add(r.date);
  }
  return new Map([...bySource].map(([s, days]) => [s, [...days].sort()]));
}

/**
 * 평소보다 오래 lesson 이 안 들어온 워커.
 *
 * 기준은 워커마다 최근 유입 간격에서 정한다 — 고정 일수를 두면 매일 보내는 워커와 주 1회 보내는 워커를 같이 볼 수 없다.
 * - 최근 recentDays 개 유입일의 간격 중 75번째 백분위 × factor (상위 25% 는 과거 멈춤이라 기준에서 뺀다.
 *   moneyball 실측: 최근 30 간격 중 26개가 1일, 나머지 2·2·4·10일 — 10일도 몰랐던 멈춤이었다)
 * - 최소 floorDays: 주말·휴가 정도로 울리지 않게
 * - 유입일이 minDays 보다 적은 워커는 보지 않는다 (시험 삼아 몇 번 보낸 워커 — blog-autopilot 은 4월 3건뿐)
 */
export function findSilentSources(daysBySource, now, { recentDays = 30, minDays = 10, factor = 3, floorDays = 3 } = {}) {
  return [...daysBySource].flatMap(([source, days]) => {
    if (days.length < minDays) return [];
    const recent = days.slice(-(recentDays + 1)).map((d) => Date.parse(`${d}T00:00:00Z`));
    const gaps = recent.slice(1).map((t, i) => Math.round((t - recent[i]) / DAY)).sort((a, b) => a - b);
    const p75 = gaps[Math.floor(gaps.length * 0.75)];
    const limitDays = Math.max(floorDays, Math.ceil(p75 * factor));
    const last = days.at(-1);
    const silentDays = Math.floor((now - Date.parse(`${last}T00:00:00Z`)) / DAY);
    return silentDays > limitDays ? [{ source, last, silentDays, limitDays, usualGapDays: p75 }] : [];
  });
}

/** 같은 워커·같은 마지막 날짜를 다룬 이슈가 있으면 (닫혔어도) 다시 만들지 않는다. 다시 들어왔다 또 멈추면 날짜가 바뀌어 새 이슈. */
export function inflowIssueTitle(s) {
  return `🚨 워커 lesson 유입 멈춤 — ${s.source} [last:${s.last}]`;
}

export function isInflowReported(s, issues) {
  return issues.some((i) => i.title.includes(s.source) && i.title.includes(`[last:${s.last}]`));
}

export function inflowIssueBody(s) {
  return [
    `\`${s.source}\` 에서 worker-lesson 이 ${s.last} 이후 ${s.silentDays}일째 들어오지 않았습니다 (평소 간격 ${s.usualGapDays}일, 알림 기준 ${s.limitDays}일 초과).`,
    "",
    "들어온 lesson 을 처리하는 검사는 입력이 0이면 알릴 게 없어서, 이 이슈가 유일한 신호입니다.",
    "",
    "확인 순서:",
    "1. 워커의 사이클이 돌고 있는지 — 워커 저장소의 최근 `policy:`/`lesson:` 커밋",
    "2. 돌고 있다면 `submit-lesson.yml` 실행 결과 — dispatch 토큰 만료·권한",
    "3. dispatch 가 됐다면 허브 `auto-ingest.yml` 의 `worker-lesson` 실행",
    "",
    "워커를 일부러 멈췄으면 이 이슈를 닫으면 됩니다. 같은 멈춤으로 다시 만들지 않습니다.",
  ].join("\n");
}
