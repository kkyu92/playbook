// 관제탑(/projects) 용: 최근 실행 중 한 번도 러너에 잡히지 않은 워크플로를 찾는다.
//
// cycle 1887: silver-autopilot `Run Pipeline` 은 runs-on [self-hosted, home] 인데 그 저장소에
// 러너가 0대라 매일 24시간 queued 뒤 cancelled — 조회 가능한 196회가 전부 cancelled, 성공 0.
// 허브 Cloudflare 워커는 dispatch 마다 204 를 받아 정상으로 기록했고, 관제탑은 queued 를
// "진행중", cancelled 를 회색 중립으로 보여 40일 넘게 아무도 몰랐다.
//
// 판정: 같은 이름의 실행 중
//   - 실행되지 않은 것 = cancelled, 또는 queued 로 QUEUED_STUCK_MIN 분 넘게 대기
//   - 실행된 것 = success / failure 등 러너가 잡아 끝낸 것
// 실행되지 않은 것이 MIN_RUNS 회 이상이고 실행된 것이 0 이면 멈춘 워크플로.
// 실패(failure)는 러너가 잡았다는 뜻이라 여기서 세지 않는다 — 실패는 배지가 이미 빨갛게 보인다.

export interface RunLike {
  name: string;
  status: string;
  conclusion: string | null;
  createdAt: string;
}

export interface StalledWorkflow {
  name: string;
  notExecuted: number;
  lastCreatedAt: string;
}

// GitHub 은 러너를 못 찾은 잡을 24시간 뒤 취소한다. 1시간이면 정상 대기열(동시 실행 제한 등)은
// 대부분 지나간다 — blog-autopilot runner-watchdog 의 STUCK 기준(60분)과 맞춘다.
export const QUEUED_STUCK_MIN = 60;
// 한 번 취소는 사람이 눌렀거나 concurrency 취소일 수 있다. 두 번 연속부터 본다.
export const MIN_RUNS = 2;

const WAITING = new Set(["queued", "waiting", "pending", "requested"]);

function isNotExecuted(run: RunLike, now: number): boolean {
  if (run.conclusion === "cancelled") return true;
  if (run.conclusion === null && WAITING.has(run.status)) {
    const ageMin = (now - new Date(run.createdAt).getTime()) / 60000;
    return ageMin > QUEUED_STUCK_MIN;
  }
  return false;
}

export function findStalledWorkflows(runs: RunLike[], now: number = Date.now()): StalledWorkflow[] {
  const byName = new Map<string, RunLike[]>();
  for (const r of runs) {
    const list = byName.get(r.name) ?? [];
    list.push(r);
    byName.set(r.name, list);
  }
  const stalled: StalledWorkflow[] = [];
  for (const [name, list] of byName) {
    const executed = list.some((r) => r.conclusion !== null && r.conclusion !== "cancelled" && r.conclusion !== "skipped");
    if (executed) continue;
    const notExecuted = list.filter((r) => isNotExecuted(r, now));
    if (notExecuted.length < MIN_RUNS) continue;
    const lastCreatedAt = list.map((r) => r.createdAt).sort().at(-1) as string;
    stalled.push({ name, notExecuted: notExecuted.length, lastCreatedAt });
  }
  return stalled;
}

/** 배지 표시: status 를 같이 봐야 queued(러너 대기)와 in_progress(실행 중)가 갈린다. */
export function runBadge(run: Pick<RunLike, "status" | "conclusion">): { label: string; tone: "success" | "error" | "warning" | "muted" } {
  if (run.conclusion === null) {
    if (WAITING.has(run.status)) return { label: "◌ 대기", tone: "warning" };
    return { label: "● 진행중", tone: "warning" };
  }
  if (run.conclusion === "success") return { label: "✓ 성공", tone: "success" };
  if (run.conclusion === "failure" || run.conclusion === "timed_out" || run.conclusion === "startup_failure")
    return { label: `✗ ${run.conclusion === "failure" ? "실패" : run.conclusion}`, tone: "error" };
  if (run.conclusion === "cancelled") return { label: "○ 취소", tone: "warning" };
  return { label: `○ ${run.conclusion}`, tone: "muted" };
}
