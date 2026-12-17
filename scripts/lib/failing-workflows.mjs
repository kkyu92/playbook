// 실패한 채 방치된 워크플로 찾기 — find-failing-workflows.mjs 가 사용.

export const FAILED = new Set(["failure", "startup_failure", "timed_out"]);

/** 최신순 실행 목록에서 마지막 성공 이후 이어진 실패. skipped·cancelled 는 성공도 실패도 아니라 건너뛴다. */
export function failureStreak(runs) {
  const streak = [];
  for (const run of runs) {
    if (FAILED.has(run.conclusion)) streak.push(run);
    else if (run.conclusion === "success") break;
  }
  return streak;
}

/**
 * 첫 실패 뒤 graceHours 가 지나도록 성공이 없는 워크플로.
 * 횟수가 아니라 시간으로 잰다 — 월 1회 작업은 "3회 연속" 이면 석 달 뒤에야 걸린다.
 *
 * runLimit = 워크플로마다 조회한 실행 수. 그만큼 꽉 찼는데 성공이 없으면 첫 실패는 조회 범위 밖이라
 * 시간을 기다리지 않는다 — 하루에 runLimit 회 넘게 도는 작업은 계속 실패해도 늘 24시간 안쪽으로 보인다 (cycle 1763).
 */
export function findUnrecovered(workflows, now, graceHours, runLimit = Infinity) {
  return workflows.flatMap(({ file, name, runs }) => {
    const streak = failureStreak(runs);
    if (streak.length === 0) return [];
    const since = streak.at(-1).createdAt;
    const startUnknown = runs.length >= runLimit && !runs.some((r) => r.conclusion === "success");
    if (!startUnknown && now - Date.parse(since) < graceHours * 3_600_000) return [];
    return [{ file, name, count: streak.length, since, latest: streak[0] }];
  });
}

export function issueTitle(f) {
  return `🚨 ${f.file} 실패 후 미복구 [run:${f.latest.databaseId}]`;
}

/**
 * 같은 워크플로의 열린 이슈가 있거나, 같은 실행을 이미 다룬 이슈가 있으면 (닫혔어도) 다시 만들지 않는다.
 * 닫힌 것까지 보는 이유: 월 1회 작업은 고친 뒤에도 다음 실행까지 마지막 결과가 실패로 남는다.
 */
export function isReported(f, issues) {
  return issues.some(
    (i) => i.title.includes(`[run:${f.latest.databaseId}]`) || (i.state === "OPEN" && i.title.includes(f.file)),
  );
}
