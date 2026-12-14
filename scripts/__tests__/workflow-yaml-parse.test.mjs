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
