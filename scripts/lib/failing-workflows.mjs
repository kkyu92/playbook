// 실패한 채 방치된 워크플로 찾기 — find-failing-workflows.mjs 가 사용.

export const FAILED = new Set(["failure", "startup_failure", "timed_out"]);

/**
 * 끝까지 돌지 못한 실행. job 이 timeout-minutes 를 넘기면 GitHub 는 실행 결과를 timed_out 이 아니라
 * cancelled 로 남긴다 (job 주석 "exceeded the maximum execution time"). 예전엔 cancelled 를 건너뛰어
 * embed-on-push 가 2026-09-19~25 매일 10분 시간 초과로 7일 연속 멈췄는데도 잡지 못했다 (cycle 1888).
 * 러너가 없어 대기하다 취소된 실행도 cancelled 다 (silver-autopilot, cycle 1887).
 * 동시 실행 대기 중 밀려난 실행도 cancelled 지만 곧 성공이 이어져 연속이 끊기고, 24시간 유예가 걸러 준다.
 */
export const INTERRUPTED = new Set(["cancelled"]);

/** 최신순 실행 목록에서 마지막 성공 이후 이어진 실패·중단. skipped 는 성공도 실패도 아니라 건너뛴다. */
export function failureStreak(runs) {
  const streak = [];
  for (const run of runs) {
    if (FAILED.has(run.conclusion) || INTERRUPTED.has(run.conclusion)) streak.push(run);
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
    // job 0개 = 워크플로 파일 자체 오류 (YAML 파싱 등). 고치기 전엔 복구되지 않으니 기다리지 않는다.
    // 호출 측이 실패한 최신 실행에만 jobs 를 채운다 — 없으면 (undefined) 일반 실패로 본다.
    // cancelled 는 job 0개여도 파일 오류가 아니다: 동시 실행 대기 중 밀려난 실행은 job 이 만들어지기 전에 끝난다.
    const fileError = FAILED.has(streak[0].conclusion) && streak[0].jobs === 0;
    if (!fileError && !startUnknown && now - Date.parse(since) < graceHours * 3_600_000) return [];
    const interrupted = streak.filter((r) => INTERRUPTED.has(r.conclusion)).length;
    return [{ file, name, count: streak.length, interrupted, since, latest: streak[0], fileError }];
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

// 시간표로 도는 실행. workflow_dispatch 는 Cloudflare Worker 의 예약 호출과 수동 실행이 섞여 있다.
const TIMED = new Set(["schedule", "workflow_dispatch"]);
const HOUR = 3_600_000;

/**
 * 실행 이력에서 추론한 주기(시간). 간격 대부분이 중앙값 근처일 때만 주기로 본다.
 * ±25% = GitHub schedule 이 몇 시간씩 밀리는 것까지 포함 (실측 하루 1회 작업의 간격 최대 31시간, cycle 1773).
 */
function cadenceHours(times) {
  const gaps = times.slice(1).map((t, i) => (times[i] - t) / HOUR);
  if (gaps.length < 3) return null;
  const median = gaps.toSorted((a, b) => a - b)[Math.floor(gaps.length / 2)];
  const near = gaps.filter((g) => Math.abs(g - median) <= median * 0.25);
  return near.length > gaps.length / 2 ? median : null;
}

/**
 * 주기적으로 돌다가 멈춘 워크플로. 실패 기록이 남지 않아 findUnrecovered 로는 볼 수 없다.
 * 예약 작업 대부분을 Cloudflare Worker 가 토큰 하나로 깨우므로, 그 토큰이 만료되면 전부 조용히 멈춘다.
 */
export function findStalled(workflows, now, graceHours) {
  return workflows.flatMap(({ file, name, runs }) => {
    const timed = runs.filter((r) => TIMED.has(r.event));
    const times = timed.map((r) => Date.parse(r.createdAt));
    const everyHours = cadenceHours(times);
    if (everyHours === null || now - times[0] <= (everyHours + graceHours) * HOUR) return [];
    return [{ file, name, everyHours: Math.round(everyHours), latest: timed[0] }];
  });
}

/** 멈춘 작업은 원인이 같을 때가 많아 이슈 하나로 묶는다. key 는 isReported 에 넘길 값. */
export function stalledReport(stalled) {
  const latest = stalled.map((s) => s.latest).reduce((a, b) => (b.databaseId > a.databaseId ? b : a));
  const label = "예약 실행 멈춤";
  return {
    key: { file: label, latest },
    title: `🚨 ${label} — ${stalled.length}개 [run:${latest.databaseId}]`,
    body: [
      "아래 작업이 평소 주기를 넘기고도 실행되지 않았습니다. 실행 자체가 없어 실패 기록은 남지 않습니다.",
      "",
      "| 워크플로 | 평소 주기 | 마지막 실행 |",
      "|---|---|---|",
      ...stalled.map((s) => `| ${s.file} | ${s.everyHours}시간 | ${s.latest.createdAt} |`),
      "",
      "여러 개가 같이 멈췄으면 Cloudflare Worker(`cloudflare-worker/`)의 `GH_DISPATCH_PAT` 만료·폐기부터 확인하세요. Worker 로그에 `[dispatch] ... FAIL 401` 이 남습니다.",
      "일부러 예약을 뺀 작업이면 이 이슈를 닫으면 됩니다. 같은 중단으로 다시 만들지 않습니다.",
    ].join("\n"),
  };
}

/**
 * 최근 실행이 전부 skipped 인 워크플로 — job 의 if 조건이 늘 거짓이라 매번 깨어나도 아무 일도 안 한다.
 * 실패도 멈춤도 아니라 findUnrecovered·findStalled 둘 다 못 본다.
 * 전부 skipped 만 본다: 조건부 job 은 원래 자주 건너뛰므로 "5건 중 3건" 같은 비율은 정상 워크플로도 걸린다.
 * 예전 silent-skip-tracker.yml 의 Scan 단계는 감시 목록 2개가 job 조건이 없어 skipped 가 나올 수 없었다
 * (2026-05 이후 실행 481건 중 0건, cycle 1875). 그래서 목록 없이 활성 워크플로 전부를 본다.
 */
export function findAlwaysSkipped(workflows, minRuns = 5) {
  return workflows.flatMap(({ file, name, runs }) =>
    runs.length >= minRuns && runs.every((r) => r.conclusion === "skipped")
      ? [{ file, name, count: runs.length, latest: runs[0] }]
      : [],
  );
}

/** 계속 건너뛰는 워크플로를 이슈 하나로 묶는다. key 는 isReported 에 넘길 값. */
export function skippedReport(skipped) {
  const latest = skipped.map((s) => s.latest).reduce((a, b) => (b.databaseId > a.databaseId ? b : a));
  const label = "job 계속 건너뜀";
  return {
    key: { file: label, latest },
    title: `🚨 ${label} — ${skipped.length}개 [run:${latest.databaseId}]`,
    body: [
      "아래 워크플로는 최근 실행이 전부 skipped 입니다. 실행은 되지만 job 의 `if:` 조건이 매번 거짓이라 아무 일도 하지 않았습니다.",
      "",
      "| 워크플로 | 최근 실행 | 전부 skipped |",
      "|---|---|---|",
      ...skipped.map((s) => `| ${s.file} | ${s.latest.createdAt} | ${s.count}건 |`),
      "",
      "job 의 `if:` 가 기대하는 값(브랜치·이벤트·라벨·작성자)이 바뀌지 않았는지 확인하세요. 일부러 끈 워크플로면 `gh workflow disable` 로 끄고 이 이슈를 닫으면 됩니다.",
    ].join("\n"),
  };
}
