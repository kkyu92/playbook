import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import yaml from "js-yaml";
import matter from "gray-matter";
import { spawnSync } from "child_process";

// auto-ingest.yml 이 워커 제목을 Journal frontmatter 에 넣을 때 쓰는 escape 줄과 title/description 줄을
// 그대로 꺼내 bash 로 돌리고, 결과를 gray-matter 로 읽는다.
// cycle 1797: 따옴표를 \" 로 바꾼 뒤 백슬래시를 두 배로 늘려 \\" 가 되어, 제목에 " 가 있으면 YAML 이 깨졌다.
const WORKFLOW = path.join(process.cwd(), ".github", "workflows", "auto-ingest.yml");

function frontmatterScript() {
  const doc = yaml.load(fs.readFileSync(WORKFLOW, "utf-8"));
  const step = doc.jobs["auto-ingest"].steps.find((s) => typeof s.run === "string" && s.run.includes("ESC_TITLE="));
  if (!step) throw new Error("auto-ingest.yml 에서 ESC_TITLE= 줄을 찾지 못함");
  const lines = step.run.split("\n").map((l) => l.trim());
  const pick = (pred, what) => {
    const found = lines.filter(pred);
    if (found.length === 0) throw new Error(`auto-ingest.yml 에서 ${what} 줄을 찾지 못함`);
    return found;
  };
  return [
    ...pick((l) => /^ESC_(TITLE|SOURCE)=/.test(l), "ESC_ 할당"),
    'echo "---"',
    ...pick((l) => l.startsWith('echo "title: \\"Playbook Journal'), "Journal title"),
    ...pick((l) => l.startsWith('echo "description: \\"자동 수집'), "Journal description"),
    'echo "---"',
  ].join("\n");
}

function render(title, source = "kkyu92/moneyballscore") {
  const res = spawnSync("bash", ["-c", "set -euo pipefail\n" + frontmatterScript()], {
    encoding: "utf-8",
    env: { ...process.env, TITLE: title, SOURCE_REPO: source, NEXT_NUM: "096" },
  });
  if (res.status !== 0) throw new Error(`frontmatter 구간 실행 실패: ${res.stderr}`);
  return matter(res.stdout).data;
}

describe("auto-ingest Journal frontmatter escape", () => {
  const cases = [
    'sweep 이 큰따옴표 from("...") 를 놓친 것 발견',
    "24연속 \"현 IA 충분\" 재확인",
    "Windows 경로 C:\\temp\\new 처리",
    "끝이 백슬래시 \\",
    "탭\t포함",
    "평범한 제목",
  ];
  for (const title of cases) {
    it(`제목을 그대로 되돌려 읽는다: ${JSON.stringify(title)}`, () => {
      const data = render(title);
      expect(data.title).toBe(`Playbook Journal 096 — ${title}`);
      expect(data.description).toBe(`자동 수집: ${title} (from kkyu92/moneyballscore)`);
    });
  }

  it("source 의 따옴표도 description 을 깨지 않는다", () => {
    const data = render("제목", 'org/"repo"');
    expect(data.description).toBe('자동 수집: 제목 (from org/"repo")');
  });
});
