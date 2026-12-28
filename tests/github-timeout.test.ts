import { describe, it, expect, vi, afterEach, beforeAll, afterAll } from "vitest";
import net from "node:net";
import { NextRequest } from "next/server";
import { updateFile, createFile, GITHUB_TIMEOUT_MS, GITHUB_TIMEOUT_STATUS, GitHubFileError } from "@/lib/github";

const { PUT } = await import("@/app/api/admin/entries/[...slug]/route");
const { POST } = await import("@/app/api/admin/entries/route");

// cycle 1980 실측: GitHub 호출에 signal 이 없어 응답 없는 연결을 20s 넘게 붙잡았다 (Node fetch 헤더 대기 300s,
// Vercel 함수 제한 300s 가 유일한 상한). 저장 버튼은 5분 '저장 중' 뒤 504 텍스트를 받아 SyntaxError 를 보여 줬다.
// 여기서는 accept 만 하고 답하지 않는 실제 서버로 실제 fetch 를 보낸다. 상한만 50ms 로 줄인다.
let server: net.Server;
let port = 0;
const realFetch = globalThis.fetch;
const realTimeout = AbortSignal.timeout.bind(AbortSignal);

beforeAll(async () => {
  server = net.createServer(() => {});
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  port = (server.address() as net.AddressInfo).port;
});
afterAll(() => server.close());

function hangGitHub() {
  vi.spyOn(AbortSignal, "timeout").mockImplementation(() => realTimeout(50));
  vi.stubGlobal("fetch", vi.fn((url: string, init?: RequestInit) =>
    realFetch(String(url).replace("https://api.github.com", `http://127.0.0.1:${port}`), init)));
}
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe("GitHub 호출 상한", () => {
  it("상한 값은 Vercel 함수 제한(300s)보다 짧다", () => {
    expect(GITHUB_TIMEOUT_MS).toBeLessThan(300_000);
  });

  it("무응답이면 상한에서 끊고 GitHubFileError(504)", async () => {
    hangGitHub();
    const t0 = Date.now();
    const err = await updateFile("content/a.mdx", "x", "sha", "m").catch((e) => e);
    expect(err).toBeInstanceOf(GitHubFileError);
    expect(err.status).toBe(GITHUB_TIMEOUT_STATUS);
    expect(Date.now() - t0).toBeLessThan(5_000);
  });

  it("createFile 도 같은 상한", async () => {
    hangGitHub();
    const err = await createFile("content/a.mdx", "x", "m").catch((e) => e);
    expect(err.status).toBe(GITHUB_TIMEOUT_STATUS);
  });

  it("접속 거부 같은 다른 네트워크 오류는 시간 초과로 바꾸지 않는다", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("fetch failed"); }));
    const err = await updateFile("content/a.mdx", "x", "sha", "m").catch((e) => e);
    expect(err).toBeInstanceOf(TypeError);
  });
});

const fm = { title: "시간 초과 시험 글", description: "설명", category: "agents", tags: [], date: "2026-12-29" };
const json = (method: string, url: string, body: unknown) =>
  new NextRequest(url, { method, body: JSON.stringify(body), headers: { "content-type": "application/json" } });

describe("쓰기 라우트 — 시간 초과는 '결과 모름' 으로 안내", () => {
  it("PUT → 504 와 새로고침 안내 (500 '서버 오류' 아님)", async () => {
    hangGitHub();
    const res = await PUT(
      json("PUT", "http://localhost/api/admin/entries/agents/x", { frontmatter: fm, content: "본문", sha: "abc" }),
      { params: Promise.resolve({ slug: ["agents", "x"] }) }
    );
    expect(res.status).toBe(504);
    expect((await res.json()).error).toContain("새로고침");
  });

  it("POST → 504 와 생성 여부 확인 안내", async () => {
    hangGitHub();
    const res = await POST(json("POST", "http://localhost/api/admin/entries", { frontmatter: fm, content: "본문" }));
    expect(res.status).toBe(504);
    expect((await res.json()).error).toContain("확인");
  });
});

describe("관제탑 조회 상한 (github-projects)", () => {
  it("무응답이면 상한에서 끊고 카드 실패 사유로 돌려준다", async () => {
    vi.stubEnv("GITHUB_TOKEN", "t"); // 모듈 로드 시점에 읽는다 — 없으면 '미설정' 조기 반환으로 시험이 헛돈다
    vi.resetModules();
    const { getProjectStatus, PROJECTS_FETCH_TIMEOUT_MS } = await import("@/lib/github-projects");
    expect(PROJECTS_FETCH_TIMEOUT_MS).toBeLessThan(300_000);
    hangGitHub();
    const t0 = Date.now();
    const status = await getProjectStatus({ name: "X", repo: "kkyu92/x", url: "https://x", description: "" });
    vi.unstubAllEnvs();
    expect(Date.now() - t0).toBeLessThan(5_000);
    expect(status.error).not.toBe("GITHUB_TOKEN 미설정");
    expect(vi.mocked(fetch)).toHaveBeenCalled();
    expect(status.error ?? status.failedSections.join()).toMatch(/abort|timeout/i);
  });
});
