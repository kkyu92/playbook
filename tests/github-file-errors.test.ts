import { describe, it, expect, vi, afterEach } from "vitest";
import { NextRequest } from "next/server";
import { getFileFromGitHub, updateFile, GitHubFileError } from "@/lib/github";

const { GET } = await import("@/app/api/admin/entries/[...slug]/route");

// cycle 1972 실측: 조회 실패를 전부 404 '엔트리를 찾을 수 없습니다' 로 보여 토큰 만료·한도 초과·GitHub 장애가
// '글이 없다' 로 읽혔다. 수정 실패 응답이 JSON 이 아니면(502 HTML) res.json() 이 먼저 터져 상태 코드가 사라졌다.
const reply = (status: number, body: string) =>
  vi.stubGlobal("fetch", vi.fn(async () => new Response(body, { status })));
const params = { params: Promise.resolve({ slug: ["agents", "some-entry"] }) };
const get = () => GET(new NextRequest("http://localhost/api/admin/entries/agents/some-entry"), params);

afterEach(() => vi.unstubAllGlobals());

describe("getFileFromGitHub — 실패 상태 보존", () => {
  it.each([401, 403, 404, 500])("%i → GitHubFileError(status)", async (status) => {
    reply(status, JSON.stringify({ message: "x" }));
    const err = await getFileFromGitHub("content/a.mdx").catch((e) => e);
    expect(err).toBeInstanceOf(GitHubFileError);
    expect(err.status).toBe(status);
  });

  it("폴더 경로(배열 응답)는 파일 아님 404", async () => {
    reply(200, JSON.stringify([{ name: "a.mdx" }]));
    const err = await getFileFromGitHub("content/agents").catch((e) => e);
    expect(err).toBeInstanceOf(GitHubFileError);
    expect(err.status).toBe(404);
  });
});

describe("updateFile — JSON 아닌 실패 응답", () => {
  it("502 HTML 이어도 GitHubFileError(502)", async () => {
    reply(502, "<html>Bad gateway</html>");
    const err = await updateFile("content/a.mdx", "x", "sha", "m").catch((e) => e);
    expect(err).toBeInstanceOf(GitHubFileError);
    expect(err.status).toBe(502);
  });
});

describe("GET /api/admin/entries/[...slug] — 없음과 못 읽음 구분", () => {
  it("GitHub 404 → 404", async () => {
    reply(404, "{}");
    expect((await get()).status).toBe(404);
  });

  it.each([401, 403, 500])("GitHub %i → 502 와 원인 안내 (404 아님)", async (status) => {
    reply(status, "{}");
    const res = await get();
    expect(res.status).toBe(502);
    expect((await res.json()).error).toContain(String(status));
  });

  it("네트워크 오류 → 502", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("fetch failed"); }));
    expect((await get()).status).toBe(502);
  });

  it("성공은 frontmatter·본문·sha", async () => {
    const content = Buffer.from("---\ntitle: 제목\n---\n본문\n").toString("base64");
    reply(200, JSON.stringify({ content, sha: "abc" }));
    expect(await (await get()).json()).toEqual({ frontmatter: { title: "제목" }, content: "본문", sha: "abc" });
  });
});
