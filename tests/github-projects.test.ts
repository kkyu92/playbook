import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const project = { name: "X", repo: "kkyu92/x", url: "https://x", description: "" };

function mockFetch(handler: (url: string) => { status: number; body?: unknown }) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      const { status, body } = handler(url);
      return new Response(JSON.stringify(body ?? {}), { status });
    })
  );
}

async function load() {
  vi.resetModules();
  return import("@/lib/github-projects");
}

describe("getProjectStatus", () => {
  beforeEach(() => vi.stubEnv("GITHUB_TOKEN", "t"));
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("토큰 없음 → 미설정 안내", async () => {
    vi.stubEnv("GITHUB_TOKEN", "");
    const { getProjectStatus } = await load();
    expect((await getProjectStatus(project)).error).toBe("GITHUB_TOKEN 미설정");
  });

  it("저장소 404 (이름 오타·토큰 권한 없음) → 빈 카드가 아니라 오류 안내", async () => {
    mockFetch(() => ({ status: 404, body: { message: "Not Found" } }));
    const { getProjectStatus } = await load();
    const s = await getProjectStatus(project);
    expect(s.error).toMatch(/404/);
  });

  it("토큰 만료 401 → 오류 안내", async () => {
    mockFetch(() => ({ status: 401 }));
    const { getProjectStatus } = await load();
    expect((await getProjectStatus(project)).error).toMatch(/401/);
  });

  it("네트워크 오류 → 오류 안내", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("ECONNRESET"); }));
    const { getProjectStatus } = await load();
    expect((await getProjectStatus(project)).error).toMatch(/ECONNRESET/);
  });

  it("저장소는 되고 일부 목록만 실패 (한도 403) → 실패한 목록 이름을 알림", async () => {
    mockFetch((url) =>
      url.endsWith("/repos/kkyu92/x")
        ? { status: 200, body: { default_branch: "main", updated_at: "2026-12-27T00:00:00Z", open_issues_count: 1, language: "TS" } }
        : url.includes("/actions/runs")
          ? { status: 403 }
          : { status: 200, body: [] }
    );
    const { getProjectStatus } = await load();
    const s = await getProjectStatus(project);
    expect(s.error).toBeNull();
    expect(s.failedSections).toEqual(["CI (403)"]);
  });

  it("정상 응답 → 오류 없음, 머지 PR 표시", async () => {
    mockFetch((url) =>
      url.endsWith("/repos/kkyu92/x")
        ? { status: 200, body: { default_branch: "main", updated_at: "2026-12-27T00:00:00Z", open_issues_count: 0, language: null } }
        : url.includes("/pulls")
          ? { status: 200, body: [{ number: 1, title: "t", state: "closed", merged_at: "2026-12-27T00:00:00Z", user: { login: "a" }, html_url: "u", updated_at: "2026-12-27T00:00:00Z" }] }
          : url.includes("/actions/runs")
            ? { status: 200, body: { workflow_runs: [] } }
            : { status: 200, body: [] }
    );
    const { getProjectStatus } = await load();
    const s = await getProjectStatus(project);
    expect(s.error).toBeNull();
    expect(s.failedSections).toEqual([]);
    expect(s.pullRequests[0].state).toBe("merged");
    expect(s.repoInfo?.language).toBe("Unknown");
  });
});
