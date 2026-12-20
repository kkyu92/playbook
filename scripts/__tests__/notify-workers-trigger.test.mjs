import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import yaml from "js-yaml";

// cycle 1826: GITHUB_TOKEN 으로 PR 을 병합하면 notify-workers.yml 의 push 트리거가 안 깨어난다.
// 다음 사람 push 의 before 는 그 병합 뒤라 Daily Ingest 새 글이 워커 태깅·알림에서 통째로 빠졌다.
// → PR 을 병합하는 워크플로는 같은 job 안에서 병합 뒤 notify-workers 를 dispatch 해야 한다.

const WORKFLOWS = ".github/workflows";
const load = (f) => yaml.load(fs.readFileSync(path.join(WORKFLOWS, f), "utf-8"));

function mergingJobs() {
  return fs.readdirSync(WORKFLOWS).filter((f) => f.endsWith(".yml")).flatMap((file) =>
    Object.entries(load(file).jobs ?? {})
      .filter(([, job]) => (job.steps ?? []).some((s) => /pulls\.merge\(/.test(s.with?.script ?? "")))
      .map(([name, job]) => ({ file, name, job })),
  );
}

describe("GITHUB_TOKEN 병합 뒤 워커 알림", () => {
  it("PR 을 병합하는 job 이 하나 이상 있다 (검사 대상 확인)", () => {
    expect(mergingJobs().length).toBeGreaterThan(0);
  });

  it("병합 step 뒤에 notify-workers dispatch 가 있고, 병합 SHA 의 부모를 base 로 넘긴다", () => {
    for (const { file, name, job } of mergingJobs()) {
      const steps = job.steps;
      const mergeIdx = steps.findIndex((s) => /pulls\.merge\(/.test(s.with?.script ?? ""));
      const merge = steps[mergeIdx];
      expect(merge.id, `${file}:${name} 병합 step id`).toBeTruthy();
      expect(merge.with.script, `${file}:${name} 병합 SHA 출력`).toMatch(/setOutput\('sha'/);

      const dispatchIdx = steps.findIndex((s) => /gh workflow run notify-workers\.yml/.test(s.run ?? ""));
      expect(dispatchIdx, `${file}:${name} notify-workers dispatch 없음`).toBeGreaterThan(mergeIdx);
      const dispatch = steps[dispatchIdx];
      expect(dispatch.if).toContain(`steps.${merge.id}.outputs.merged`);
      expect(dispatch.env.MERGE_SHA).toContain(`steps.${merge.id}.outputs.sha`);
      expect(dispatch.run).toMatch(/base_sha="\$\{MERGE_SHA\}~1"/);
    }
  });

  it("dispatch 를 쓰려면 actions: write 권한이 있다", () => {
    for (const { file, job } of mergingJobs()) {
      const perms = job.permissions ?? load(file).permissions ?? {};
      expect(perms.actions, file).toBe("write");
    }
  });

  it("notify-workers 는 dispatch 입력 base_sha 를 쓰고, dispatch 실행은 봇 HEAD 에서도 skip 하지 않는다", () => {
    const doc = load("notify-workers.yml");
    expect(doc.on.workflow_dispatch.inputs.base_sha).toBeTruthy();
    const steps = doc.jobs.notify.steps;
    const detect = steps.find((s) => s.id === "detect");
    expect(detect.run).toMatch(/github\.event\.before \|\| github\.event\.inputs\.base_sha/);
    const guard = steps.find((s) => s.id === "guard");
    const dispatchBypass = guard.run.indexOf('"workflow_dispatch"');
    const botSkip = guard.run.indexOf("github-actions[bot]");
    expect(dispatchBypass).toBeGreaterThan(-1);
    expect(dispatchBypass).toBeLessThan(botSkip);
  });
});
