import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { slugFromTitle } from "@/lib/entry-slug";
import { getFullManifest } from "@/lib/content";

const createFile = vi.fn();
vi.mock("@/lib/github", async () => {
  const actual = await vi.importActual<typeof import("@/lib/github")>("@/lib/github");
  return { ...actual, createFile: (...a: unknown[]) => createFile(...a) };
});

const { POST } = await import("@/app/api/admin/entries/route");
const { GitHubFileError } = await import("@/lib/github");

function publish(title: string, category = "agents") {
  return POST(
    new NextRequest("http://localhost/api/admin/entries", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        frontmatter: { title, category, date: "2026-12-25", tags: [], description: "설명" },
        content: "본문",
      }),
    })
  );
}

// cycle 1906 실측: 이전 규칙은 아래 제목에서 빈 slug·하이픈 끝·글자 손실
describe("slugFromTitle", () => {
  it.each([
    ["Hello World", "hello-world"],
    ["한글 제목", "한글-제목"],
    ["  공백 제목  ", "공백-제목"],
    ["무엇인가 ?", "무엇인가"],
    ["Next.js 16 — 정리", "next-js-16-정리"],
    ["ㅋㅋ 자모", "ㅋㅋ-자모"],
    ["café 리뷰", "café-리뷰"],
    ["Don't Panic", "dont-panic"],
  ])("%j → %j", (title, slug) => {
    expect(slugFromTitle(title)).toBe(slug);
  });

  it.each(["???", "!!! ---", "   "])("글자·숫자 없는 %j → null", (title) => {
    expect(slugFromTitle(title)).toBeNull();
  });

  it("경로 구분자·점은 slug 에 남지 않는다", () => {
    expect(slugFromTitle("../../etc/passwd")).toBe("etc-passwd");
  });
});

describe("관리자 발행 POST", () => {
  beforeEach(() => {
    createFile.mockReset();
    createFile.mockResolvedValue({ sha: "abc" });
  });

  it("정상 제목은 정리된 slug 로 저장", async () => {
    const res = await publish("  무엇인가 ?  ");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, slug: "agents/무엇인가" });
    expect(createFile.mock.calls[0][0]).toBe("content/agents/무엇인가.mdx");
  });

  it("기호뿐 제목은 400 — 빈 파일명(.mdx) 으로 저장하지 않는다", async () => {
    const res = await publish("???");
    expect(res.status).toBe(400);
    expect(createFile).not.toHaveBeenCalled();
  });

  it("이미 있는 글과 같은 slug 면 GitHub 호출 전에 409", async () => {
    const existing = getFullManifest().entries.find((e) => e.slug.startsWith("agents/"))!;
    const title = existing.slug.split("/")[1].replace(/-/g, " ");
    expect(slugFromTitle(title)).toBe(existing.slug.split("/")[1]);
    const res = await publish(title);
    expect(res.status).toBe(409);
    expect((await res.json()).error).toContain(existing.slug);
    expect(createFile).not.toHaveBeenCalled();
  });

  it("manifest 에 없지만 GitHub 에 있으면 (422) 500 대신 409", async () => {
    createFile.mockRejectedValue(new GitHubFileError("파일 생성에 실패했습니다.", 422));
    const res = await publish("빌드 이후 발행된 제목");
    expect(res.status).toBe(409);
  });

  it("그 밖의 GitHub 실패는 그대로 500", async () => {
    createFile.mockRejectedValue(new GitHubFileError("파일 생성에 실패했습니다.", 401));
    expect((await publish("다른 제목")).status).toBe(500);
  });
});
