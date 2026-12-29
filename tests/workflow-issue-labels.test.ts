import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

// 워크플로가 허브 저장소에 이슈를 만들 때 붙이는 라벨은 같은 워크플로들 안에서 `gh label create` 로
// 만들어 둬야 한다. 라벨이 없으면 `gh issue create --label X` 가 실패하고, `|| gh issue create`
// (라벨 없이 재시도) 를 붙인 곳은 이슈가 라벨 없이 생겨 다음 실행의 `gh issue list --label X`
// 중복 확인이 못 찾아 매번 새 이슈를 만든다. gemini-key-health.yml 의 gemini-health 가 그 상태였다
// (저장소에 라벨 없음, cycle 2008).
const DIR = path.join(__dirname, "..", ".github", "workflows");

export function collectIssueLabels(sources: Record<string, string>) {
  const created = new Set<string>();
  const uses: Array<{ file: string; label: string }> = [];
  for (const [file, raw] of Object.entries(sources)) {
    const src = raw.replace(/\\\n\s*/g, " "); // 줄 이음 합치기
    for (const m of src.matchAll(/gh label create\s+["']?([^\s"'$]+)/g)) created.add(m[1]);
    for (const line of src.split("\n")) {
      if (!/gh issue create\b/.test(line) || /--repo\b/.test(line)) continue; // 다른 저장소는 대상 아님
      for (const m of line.matchAll(/--label[ =]+(?:"([^"]+)"|'([^']+)'|(\S+))/g)) {
        for (const label of (m[1] ?? m[2] ?? m[3]).split(",").map((s) => s.trim())) {
          if (label && !label.includes("$")) uses.push({ file, label }); // 변수 라벨은 정적 판정 불가
        }
      }
    }
  }
  return { created, missing: uses.filter((u) => !created.has(u.label)) };
}

describe("워크플로 이슈 라벨 bootstrap", () => {
  it("허브 저장소 이슈에 붙이는 라벨은 전부 어딘가에서 gh label create 된다", () => {
    const sources = Object.fromEntries(
      fs
        .readdirSync(DIR)
        .filter((f) => /\.ya?ml$/.test(f))
        .map((f) => [f, fs.readFileSync(path.join(DIR, f), "utf8")]),
    );
    expect(collectIssueLabels(sources).missing).toEqual([]);
  });

  it("깨진 입력: label create 없이 쓰는 라벨을 잡는다 (줄 이음·쉼표 목록 포함)", () => {
    const { missing } = collectIssueLabels({
      "a.yml": [
        'gh label create ok-label --color fff 2>/dev/null || true',
        'gh issue create --title "t" --body "b" \\',
        '  --label "ok-label,missing-one"',
        'gh issue create --title t --label lonely || gh issue create --title t',
        'gh issue create --repo other/repo --label worker-only',
        'gh issue create --label "$LABELS"',
      ].join("\n"),
    });
    expect(missing).toEqual([
      { file: "a.yml", label: "missing-one" },
      { file: "a.yml", label: "lonely" },
    ]);
  });
});
