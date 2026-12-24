import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const updateFile = vi.fn();
const deleteFile = vi.fn();
vi.mock("@/lib/github", async () => {
  const actual = await vi.importActual<typeof import("@/lib/github")>("@/lib/github");
  return {
    ...actual,
    updateFile: (...a: unknown[]) => updateFile(...a),
    deleteFile: (...a: unknown[]) => deleteFile(...a),
  };
});

const { PUT, DELETE } = await import("@/app/api/admin/entries/[...slug]/route");
const { GitHubFileError } = await import("@/lib/github");

const params = { params: Promise.resolve({ slug: ["agents", "some-entry"] }) };
const req = (method: string, body: unknown) =>
  new NextRequest("http://localhost/api/admin/entries/agents/some-entry", {
    method,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
const fm = { title: "제목", category: "agents", date: "2026-12-25", tags: [], description: "설명" };

// cycle 1907 실측: GitHub 는 낡은 sha 에 수정·삭제 모두 409 ("does not match") 를 주는데 500 '서버 오류' 로 보였다
describe("관리자 수정 PUT / 삭제 DELETE — GitHub sha 충돌", () => {
  beforeEach(() => {
    updateFile.mockReset();
    deleteFile.mockReset();
  });

  it("수정: GitHub 409 → 409 와 새로고침 안내", async () => {
    updateFile.mockRejectedValue(new GitHubFileError("파일 수정에 실패했습니다.", 409));
    const res = await PUT(req("PUT", { frontmatter: fm, content: "본문", sha: "old" }), params);
    expect(res.status).toBe(409);
    expect((await res.json()).error).toContain("새로고침");
  });

  it("삭제: GitHub 409 → 409 와 새로고침 안내", async () => {
    deleteFile.mockRejectedValue(new GitHubFileError("파일 삭제에 실패했습니다.", 409));
    const res = await DELETE(req("DELETE", { sha: "old" }), params);
    expect(res.status).toBe(409);
    expect((await res.json()).error).toContain("새로고침");
  });

  it("다른 GitHub 실패는 그대로 500", async () => {
    updateFile.mockRejectedValue(new GitHubFileError("파일 수정에 실패했습니다.", 401));
    deleteFile.mockRejectedValue(new GitHubFileError("파일 삭제에 실패했습니다.", 401));
    expect((await PUT(req("PUT", { frontmatter: fm, content: "", sha: "s" }), params)).status).toBe(500);
    expect((await DELETE(req("DELETE", { sha: "s" }), params)).status).toBe(500);
  });

  it("성공하면 새 sha 를 돌려준다", async () => {
    updateFile.mockResolvedValue({ sha: "new" });
    const res = await PUT(req("PUT", { frontmatter: fm, content: "본문", sha: "old" }), params);
    expect(await res.json()).toEqual({ ok: true, sha: "new" });
  });
});
