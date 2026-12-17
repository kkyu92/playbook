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

// 2026-05-12 Push 정책 전환(PR 없이 main 직접 커밋 + 회전 끝 batch push) 이후 PR 이벤트에만 반응하던
// 워크플로가 0회 실행으로 조용히 멈췄다 — auto-workers-tag(7개월), auto-cross-update-shadow(7개월),
// 그에 기대던 notify-workers(6개월). run 이 없으니 실패 경보도 없다
// (docs/solutions/ci-github-actions/2026-12-14-push-policy-dependent-workflow-silent-death.md).
// workflow_dispatch(수동) 는 자동 실행이 아니므로 제외하고, 자동 트리거가 pull_request* 뿐이면 실패.
// PR 전용이 정말 의도라면 아래 허용 목록에 이유와 함께 추가.
const PR_ONLY_ALLOWED = new Set([]);

function autoTriggers(doc) {
  const on = doc.on ?? doc[true]; // js-yaml 은 YAML 1.1 에서 `on:` 키를 true 로 읽을 수 있음
  const keys = typeof on === "string" ? [on] : Array.isArray(on) ? on : Object.keys(on || {});
  return keys.filter((k) => k !== "workflow_dispatch");
}

function isPrOnly(doc) {
  const auto = autoTriggers(doc);
  return auto.length > 0 && auto.every((k) => k.startsWith("pull_request"));
}

describe("workflow PR 전용 트리거 (Push 정책 사각지대)", () => {
  it.each(files.filter((f) => !PR_ONLY_ALLOWED.has(f)))("%s 는 PR 이벤트 말고도 자동 트리거가 있음", (f) => {
    const doc = yaml.load(fs.readFileSync(path.join(WORKFLOWS_DIR, f), "utf-8"));
    expect(isPrOnly(doc)).toBe(false);
  });

  it("PR 전용 워크플로를 잡음 (회귀 재현)", () => {
    expect(isPrOnly({ on: { pull_request: { types: ["closed"] }, workflow_dispatch: {} } })).toBe(true);
    expect(isPrOnly({ [true]: ["pull_request_target"] })).toBe(true);
    expect(isPrOnly({ on: { pull_request: {}, push: { branches: ["main"] } } })).toBe(false);
    expect(isPrOnly({ on: { workflow_dispatch: {} } })).toBe(false);
  });

  // tsc 가 CI 에 없던 동안 테스트 파일 타입 오류가 방치됐다 (cycle 1713).
  // 빌드보다 먼저 돌아야 몇 분짜리 build 전에 실패한다.
  it("ci.yml 이 build 전에 typecheck · lint · test 를 돈다", () => {
    const doc = yaml.load(fs.readFileSync(path.join(WORKFLOWS_DIR, "ci.yml"), "utf-8"));
    const runs = Object.values(doc.jobs).flatMap((j) => (j.steps || []).map((s) => s.run).filter(Boolean));
    const at = (cmd) => runs.findIndex((r) => r.trim() === cmd);
    const build = at("pnpm build");
    expect(build).toBeGreaterThan(-1);
    for (const cmd of ["pnpm typecheck", "pnpm lint", "pnpm test"]) {
      expect(at(cmd), cmd).toBeGreaterThan(-1);
      expect(at(cmd), cmd).toBeLessThan(build);
    }
  });
});

// 워크플로 11개가 각자 node-version: "20" 을 적어 둔 채 로컬은 24 로 올라가 있었다 (cycle 1717).
// Node 20 은 2026-04 지원 종료. 버전을 파일마다 적으면 한 곳만 올리고 나머지가 남는다 —
// .nvmrc 한 곳만 보게 하고, package.json engines(Vercel 빌드가 읽음)·@types/node 도 같은 major 인지 묶어 검사.
function findNodePinGaps(doc) {
  const gaps = [];
  for (const [jobName, job] of Object.entries(doc?.jobs || {})) {
    const steps = job?.steps || [];
    steps.forEach((step, i) => {
      if (!String(step.uses ?? "").startsWith("actions/setup-node@")) return;
      const w = step.with || {};
      if (w["node-version"] != null) gaps.push({ job: jobName, why: "node-version 직접 지정" });
      else if (w["node-version-file"] !== ".nvmrc") gaps.push({ job: jobName, why: "node-version-file 이 .nvmrc 가 아님" });
      // .nvmrc 는 체크아웃된 뒤에야 존재한다
      const checkedOut = steps.slice(0, i).some((s) => String(s.uses ?? "").startsWith("actions/checkout@") && !s.with?.path);
      if (!checkedOut) gaps.push({ job: jobName, why: "setup-node 앞에 repo 루트 checkout 없음" });
    });
  }
  return gaps;
}

describe("workflow node 버전 단일 출처 (.nvmrc)", () => {
  it.each(files)("%s 의 setup-node 는 .nvmrc 를 읽음", (f) => {
    const doc = yaml.load(fs.readFileSync(path.join(WORKFLOWS_DIR, f), "utf-8"));
    expect(findNodePinGaps(doc)).toEqual([]);
  });

  it(".nvmrc · engines.node · @types/node 의 major 가 같음", () => {
    const major = (s) => String(s).match(/\d+/)?.[0];
    const nvmrc = major(fs.readFileSync(path.join(process.cwd(), ".nvmrc"), "utf-8"));
    const pkg = JSON.parse(fs.readFileSync(path.join(process.cwd(), "package.json"), "utf-8"));
    expect(nvmrc).toBeTruthy();
    expect(major(pkg.engines?.node)).toBe(nvmrc);
    expect(major(pkg.devDependencies["@types/node"])).toBe(nvmrc);
  });

  it("직접 지정 · checkout 누락을 잡음 (회귀 재현)", () => {
    const job = (steps) => ({ jobs: { a: { steps } } });
    const co = { uses: "actions/checkout@v5" };
    const ok = { uses: "actions/setup-node@v5", with: { "node-version-file": ".nvmrc" } };
    expect(findNodePinGaps(job([co, ok]))).toEqual([]);
    expect(findNodePinGaps(job([co, { uses: "actions/setup-node@v5", with: { "node-version": "20" } }]))).toEqual([
      { job: "a", why: "node-version 직접 지정" },
    ]);
    expect(findNodePinGaps(job([ok]))).toEqual([{ job: "a", why: "setup-node 앞에 repo 루트 checkout 없음" }]);
    expect(findNodePinGaps(job([{ uses: "actions/checkout@v5", with: { path: "sub" } }, ok]))).toHaveLength(1);
  });
});

// hub-self-report 라벨은 모든 워크플로가 함께 쓴다. 라벨만으로 첫 이슈를 고르면 다른 워크플로의 이슈에
// 댓글이 달려 새 실패가 묻힌다 (cycle 1770: 4개 파일). 조회는 제목으로 거르고, 그 문자열이 만드는 제목에도 있어야 한다.
function findSelfReportGaps(text) {
  const gaps = [];
  const titles = [...text.matchAll(/--title "([^"]*)"/g)].map((m) => m[1]);
  const lookups = text.matchAll(/EXISTING=\$\(((?:[^\n]*\\\n)*[^\n]*)/g);
  for (const [, cmd] of lookups) {
    if (!/hub-self-report/.test(cmd)) continue;
    const key = cmd.match(/\.title \| contains\("([^"]+)"\)/)?.[1] ?? cmd.match(/--search "(\S+) in:title"/)?.[1];
    if (!key) gaps.push("제목으로 거르지 않음");
    else if (!titles.some((t) => t.includes(key))) gaps.push(`만드는 제목에 "${key}" 없음`);
  }
  return gaps;
}

describe("workflow 자가 보고 이슈 조회", () => {
  it.each(files)("%s 는 자기 이슈에만 댓글을 단다", (f) => {
    expect(findSelfReportGaps(fs.readFileSync(path.join(WORKFLOWS_DIR, f), "utf-8"))).toEqual([]);
  });

  it("라벨만 보거나 제목이 어긋난 조회를 잡음 (회귀 재현)", () => {
    const lookup = (jq) => `EXISTING=$(gh issue list \\\n  --label "hub-self-report" \\\n  --jq '${jq}')\n`;
    const select = '[.[] | select(.title | contains("a.yml"))][0].number';
    expect(findSelfReportGaps(lookup(".[0].number"))).toEqual(["제목으로 거르지 않음"]);
    expect(findSelfReportGaps(`${lookup(select)}--title "a 실패"`)).toEqual(['만드는 제목에 "a.yml" 없음']);
    expect(findSelfReportGaps(`${lookup(select)}--title "a.yml 실패"`)).toEqual([]);
  });
});
