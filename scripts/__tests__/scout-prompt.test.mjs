import { describe, it, expect } from "vitest";
import { buildScoutPrompt, formatCategoryList } from "../lib/scout-prompt.mjs";

const prompt = buildScoutPrompt({
  projects: [
    { id: "playbook", name: "playbook", repo: "o/playbook", direction: "위키" },
    { id: "w1", name: "w1", repo: "o/w1", direction: "워커 1" },
    { id: "w2", name: "w2", repo: "o/w2", direction: "워커 2" },
  ],
  wrappedArticles: "<A>기사</A>",
  backlogText: "BACKLOG",
  rejectionsText: "REJECTIONS",
  categories: ["c1", "c2"],
});
const section = (from, to) => prompt.slice(prompt.indexOf(from), prompt.indexOf(to));

describe("buildScoutPrompt", () => {
  it("입력이 모두 들어간다", () => {
    for (const t of ["<A>기사</A>", "BACKLOG", "REJECTIONS", "c1, c2", "playbook | w1 | w2"]) {
      expect(prompt).toContain(t);
    }
  });

  // cycle 1746: 워커용 기준이 공통 목록에 섞이면 playbook 매칭까지 0건이 된다.
  it("워커 전용 기준은 공통 목록이 아니라 워커 절에만 있다", () => {
    const common = section("### 공통", "### 워커 매칭에만 추가");
    const worker = section("### 워커 매칭에만 추가", "## 출력 규칙");
    for (const rule of ["기사에서 나온 기법", "실행 환경 일치"]) {
      expect(common).not.toContain(rule);
      expect(worker).toContain(rule);
    }
    expect(worker).toContain("w1 / w2");
    expect(worker).toContain("playbook 매칭은");
  });

  it("기각 사례는 워커 매칭에만 적용된다고 밝힌다", () => {
    expect(prompt).toMatch(/## 최근 기각된 워커 매칭 .*playbook 매칭과는 무관/);
  });
});

// cycle 1998: "갭 있는 카테고리 우선" 지시에 글 수가 없어 따를 수 없었다
describe("formatCategoryList", () => {
  const coverage = { categories: [{ name: "c1", count: 30 }, { name: "c2", count: 3 }], gaps: [{ name: "c2" }] };
  it("활성 글 수와 갭 표시를 붙인다", () => {
    expect(formatCategoryList(["c1", "c2"], coverage)).toBe("c1 (30편), c2 (3편, 갭)");
  });
  it("coverage 가 없으면 이름만", () => {
    expect(formatCategoryList(["c1", "c2"])).toBe("c1, c2");
  });
  it("프롬프트에 글 수가 들어간다", () => {
    const p = buildScoutPrompt({ projects: [{ id: "playbook", name: "playbook", repo: "o/p", direction: "d" }], wrappedArticles: "", backlogText: "", rejectionsText: "", categories: ["c1", "c2"], coverage });
    expect(p).toContain("c2 (3편, 갭)");
  });
});
