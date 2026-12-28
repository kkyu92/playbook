import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import yaml from "js-yaml";

// cycle 1978: timeout-minutes 없는 job 은 GitHub 기본 360분까지 붙잡힌다.
// gh 는 호출당 60초에서 끊기지만 git push·pnpm install·node 스크립트는 제한이 없다.
// auto-ingest 는 concurrency cancel-in-progress=false 라 한 번 멈추면 같은 그룹(lesson-queue)
// 의 다음 실행이 6시간 대기하고, 대기열은 1개만 남아 그 사이 들어온 나머지는 취소된다.
//
// 그리고 job 제한에 걸리면 job 은 "취소" 로 끝나 `if: failure()` 실패 알림 단계가 돌지 않는다.
// 그래서 실패 알림이 있는 job 은 run 단계마다 제한을 두고(단계 제한 초과 = 단계 실패 →
// failure() 참), 그 합이 job 제한보다 작아 job 제한이 먼저 닿지 않게 한다.
const WORKFLOWS_DIR = path.join(process.cwd(), ".github", "workflows");

export function findJobTimeoutProblems(doc) {
  const problems = [];
  for (const [jobId, job] of Object.entries(doc?.jobs || {})) {
    if (job.uses) continue; // 재사용 워크플로 호출 — 제한은 호출된 쪽에서
    const jobLimit = job["timeout-minutes"];
    if (typeof jobLimit !== "number") {
      problems.push(`${jobId}: job timeout-minutes 없음 (기본 360분)`);
      continue;
    }
    const steps = job.steps || [];
    const hasFailureReport = steps.some((s) => /\bfailure\(\)/.test(String(s.if ?? "")));
    if (!hasFailureReport) continue;
    let sum = 0;
    for (const s of steps.filter((s) => s.run != null)) {
      const t = s["timeout-minutes"];
      if (typeof t !== "number") problems.push(`${jobId}/${s.name || s.id}: 실패 알림 job 의 run 단계에 timeout-minutes 없음`);
      else sum += t;
    }
    if (sum >= jobLimit) problems.push(`${jobId}: run 단계 제한 합 ${sum}분 ≥ job 제한 ${jobLimit}분 — job 제한이 먼저 닿으면 실패 알림이 안 돈다`);
  }
  return problems;
}

const files = fs.readdirSync(WORKFLOWS_DIR).filter((f) => /\.ya?ml$/.test(f));

describe("job 제한 시간", () => {
  it.each(files)("%s", (f) => {
    const doc = yaml.load(fs.readFileSync(path.join(WORKFLOWS_DIR, f), "utf-8"));
    expect(findJobTimeoutProblems(doc)).toEqual([]);
  });

  it("job 제한이 없으면 잡는다", () => {
    expect(findJobTimeoutProblems({ jobs: { a: { steps: [{ run: "x" }] } } })).toEqual([
      "a: job timeout-minutes 없음 (기본 360분)",
    ]);
  });

  it("재사용 워크플로 호출 job 은 건너뛴다", () => {
    expect(findJobTimeoutProblems({ jobs: { a: { uses: "./.github/workflows/x.yml" } } })).toEqual([]);
  });

  it("실패 알림 job 의 run 단계에 제한이 없으면 잡는다", () => {
    const doc = {
      jobs: {
        a: {
          "timeout-minutes": 15,
          steps: [
            { uses: "actions/checkout@v4" },
            { name: "work", run: "x" },
            { name: "report", if: "failure()", run: "y", "timeout-minutes": 3 },
          ],
        },
      },
    };
    expect(findJobTimeoutProblems(doc)).toEqual(["a/work: 실패 알림 job 의 run 단계에 timeout-minutes 없음"]);
  });

  it("단계 제한 합이 job 제한 이상이면 잡는다", () => {
    const doc = {
      jobs: {
        a: {
          "timeout-minutes": 10,
          steps: [
            { name: "work", run: "x", "timeout-minutes": 7 },
            { name: "report", if: "failure()", run: "y", "timeout-minutes": 3 },
          ],
        },
      },
    };
    expect(findJobTimeoutProblems(doc)).toEqual([
      "a: run 단계 제한 합 10분 ≥ job 제한 10분 — job 제한이 먼저 닿으면 실패 알림이 안 돈다",
    ]);
  });

  it("실패 알림 없는 job 은 job 제한만 본다", () => {
    expect(findJobTimeoutProblems({ jobs: { a: { "timeout-minutes": 5, steps: [{ run: "x" }] } } })).toEqual([]);
  });
});
