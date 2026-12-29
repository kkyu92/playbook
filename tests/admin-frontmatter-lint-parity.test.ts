import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

// cycle 2013: 관리자 저장 경로가 zod 만 봐서 아래 값이 저장되고, 그 커밋이 CI lint:wiki --strict 에서 막혔다
const updateFile = vi.fn();
const createFile = vi.fn();
vi.mock("@/lib/github", async () => {
  const actual = await vi.importActual<typeof import("@/lib/github")>("@/lib/github");
  return {
    ...actual,
    updateFile: (...a: unknown[]) => updateFile(...a),
    createFile: (...a: unknown[]) => createFile(...a),
  };
});

const { PUT } = await import("@/app/api/admin/entries/[...slug]/route");
const { POST } = await import("@/app/api/admin/entries/route");

const base = { title: "관리자 검사 일치 확인용 제목", category: "agents", date: "2026-12-30", tags: ["a"], description: "설명" };
const put = (frontmatter: object, slug = ["agents", "some-entry"]) =>
  PUT(
    new NextRequest(`http://localhost/api/admin/entries/${slug.join("/")}`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ frontmatter, content: "본문", sha: "s" }),
    }),
    { params: Promise.resolve({ slug }) }
  );
const post = (frontmatter: object) =>
  POST(
    new NextRequest("http://localhost/api/admin/entries", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ frontmatter, content: "본문" }),
    })
  );

const broken: Array<[string, object, string]> = [
  ["공백 제목", { title: "  " }, "title"],
  ["줄바꿈 제목", { title: "가\n나" }, "single line"],
  ["빈 설명", { description: "" }, "description"],
  ["점 구분 날짜", { date: "2026.12.30" }, "date"],
  ["형식 틀린 last_verified", { last_verified: "미검증" }, "last_verified"],
  ["중복 태그", { tags: ["a", "a"] }, "duplicate"],
  ["보기 수를 넘는 quiz answer", { quiz: [{ question: "q", choices: ["x", "y"], answer: 2 }] }, "answer"],
];

describe("관리자 저장이 lint 와 같은 frontmatter 검사를 쓴다", () => {
  beforeEach(() => {
    updateFile.mockReset().mockResolvedValue({ sha: "n" });
    createFile.mockReset().mockResolvedValue({ sha: "n" });
  });

  it.each(broken)("수정 PUT: %s → 400, GitHub 에 쓰지 않음", async (_n, over, word) => {
    const res = await put({ ...base, ...over });
    expect(res.status).toBe(400);
    expect((await res.json()).error).toContain(word);
    expect(updateFile).not.toHaveBeenCalled();
  });

  it.each(broken.filter(([n]) => n !== "공백 제목"))("새 글 POST: %s → 400, GitHub 에 쓰지 않음", async (_n, over, word) => {
    const res = await post({ ...base, ...over });
    expect(res.status).toBe(400);
    expect((await res.json()).error).toContain(word);
    expect(createFile).not.toHaveBeenCalled();
  });

  it("저널 글을 series 없이 수정 → 400", async () => {
    const res = await put(base, ["journal", "001-x"]);
    expect(res.status).toBe(400);
    expect((await res.json()).error).toContain("playbook-journal");
  });

  it("정상 값은 그대로 저장", async () => {
    expect((await put(base)).status).toBe(200);
    expect(updateFile).toHaveBeenCalledOnce();
  });
});
