import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import yaml from "js-yaml";

// GitHub Actions 는 YAML 파싱 실패 시 0초 "workflow file issue" 로 조용히 죽는다 (로그 없음).
// heredoc 종료 토큰이 column 0 에 오면 `run: |` 블록이 거기서 끊겨 파싱 실패 —
// notify-workers 3회 + incident-auto-close 20+ 연속 실패 (docs/solutions/ci-github-actions/2026-07-06-*).
// 로컬 vitest 에서 미리 파싱해 push 전에 잡는다.
const WORKFLOWS_DIR = path.join(process.cwd(), ".github", "workflows");
const files = fs.readdirSync(WORKFLOWS_DIR).filter((f) => /\.ya?ml$/.test(f));

describe("workflow yaml 파싱", () => {
  it("워크플로 파일이 1개 이상", () => {
    expect(files.length).toBeGreaterThan(0);
  });

  it.each(files)("%s 가 YAML 로 파싱되고 jobs 를 가짐", (f) => {
    const doc = yaml.load(fs.readFileSync(path.join(WORKFLOWS_DIR, f), "utf-8"));
    expect(doc && typeof doc.jobs).toBe("object");
  });

  it("column-0 heredoc 종료 토큰은 파싱 실패로 잡힘 (회귀 재현)", () => {
    const broken = [
      "on: push",
      "jobs:",
      "  a:",
      "    runs-on: ubuntu-latest",
      "    steps:",
      "      - run: |",
      "          python3 - <<'PYEOF'",
      "import json, re",
      "print(1)",
      "PYEOF",
      "",
    ].join("\n");
    expect(() => yaml.load(broken)).toThrow();
  });
});

// guard skip cascade: step X 에 자체 if 가 있어 X 가 skip 되면 steps.X.outputs.* 는 빈 문자열이 되고,
// 후속 step 의 `steps.X.outputs.skip != 'true'` 는 '' != 'true' = 참 → 실행돼 버린다.
// 그래서 후속 step 은 X 의 if 가 보는 step 들도 같이 조건에 넣어야 한다.
// notify-workers 2회 재발 (docs/solutions/ci-github-actions/2026-05-02-*) 후 7개월간 문서로만 남아 있다가
// auto-workers-tag 에 같은 갭이 4곳 남은 것을 cycle 1693 에서 발견 → 자동 게이트화.
const stepRefs = (cond) =>
  new Set([...String(cond ?? "").matchAll(/steps\.([A-Za-z0-9_-]+)\./g)].map((m) => m[1]));

function findGuardCascadeGaps(doc) {
  const gaps = [];
  for (const [jobName, job] of Object.entries(doc?.jobs || {})) {
    const steps = job?.steps || [];
    const byId = Object.fromEntries(steps.filter((s) => s.id).map((s) => [s.id, s]));
    steps.forEach((step, i) => {
      const cond = String(step.if ?? "");
      for (const m of cond.matchAll(/steps\.([A-Za-z0-9_-]+)\.outputs\.[A-Za-z0-9_-]+\s*!=\s*['"]true['"]/g)) {
        const upstream = byId[m[1]];
        if (!upstream || upstream.if == null) continue;
        const have = stepRefs(cond);
        const missing = [...stepRefs(upstream.if)].filter((id) => !have.has(id));
        if (missing.length) gaps.push({ job: jobName, step: step.name || step.id || `#${i}`, upstream: m[1], missing });
      }
    });
  }
  return gaps;
}

describe("workflow guard skip cascade", () => {
  it.each(files)("%s 후속 step 이 상위 guard 조건을 빠뜨리지 않음", (f) => {
    const doc = yaml.load(fs.readFileSync(path.join(WORKFLOWS_DIR, f), "utf-8"));
    expect(findGuardCascadeGaps(doc)).toEqual([]);
  });

  it("guard 를 빠뜨린 후속 step 을 잡음 (회귀 재현)", () => {
    const doc = {
      jobs: {
        a: {
          steps: [
            { id: "guard", run: "echo" },
            { id: "detect", if: "steps.guard.outputs.skip != 'true'", run: "echo" },
            { name: "bad", if: "steps.detect.outputs.skip != 'true'", run: "echo" },
            { name: "ok", if: "steps.guard.outputs.skip != 'true' && steps.detect.outputs.skip != 'true'", run: "echo" },
          ],
        },
      },
    };
    expect(findGuardCascadeGaps(doc)).toEqual([{ job: "a", step: "bad", upstream: "detect", missing: ["guard"] }]);
  });
});
