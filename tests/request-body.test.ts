import { describe, it, expect, beforeEach, vi } from "vitest";
import { NextRequest } from "next/server";
import { readJsonObject } from "@/lib/request-body";
import { POST as login } from "@/app/api/auth/login/route";
import { POST as createEntry } from "@/app/api/admin/entries/route";
import { PUT as updateEntry, DELETE as deleteEntry } from "@/app/api/admin/entries/[...slug]/route";

function req(body: string | undefined, ip = "10.0.0.1") {
  return new NextRequest("http://localhost/api/x", {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": ip },
    body,
  });
}

const slugParams = { params: Promise.resolve({ slug: ["agents", "x"] }) };

describe("readJsonObject", () => {
  it("JSON 객체는 통과시킨다", async () => {
    const r = await readJsonObject(req('{"a":1}'));
    expect(r.ok && r.body).toEqual({ a: 1 });
  });

  it.each([
    ["JSON 아님", "not-json"],
    ["빈 본문", undefined],
    ["null", "null"],
    ["배열", "[1]"],
    ["숫자", "42"],
  ])("%s 이면 400", async (_name, body) => {
    const r = await readJsonObject(req(body));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.response.status).toBe(400);
  });
});

// cycle 1900 실측: 아래 요청들이 전부 500 (서버 오류) 이었다
describe("라우트가 잘못된 본문에 500 대신 400", () => {
  beforeEach(() => {
    vi.stubEnv("ADMIN_PASSWORD", "testpassword123");
    vi.stubEnv("ADMIN_SECRET", "testsecretatleast16chars");
  });

  it("로그인: JSON 아님 → 400", async () => {
    expect((await login(req("not-json", "10.0.1.1"))).status).toBe(400);
  });

  it("로그인: 빈 본문 → 400", async () => {
    expect((await login(req(undefined, "10.0.1.2"))).status).toBe(400);
  });

  it("로그인: 비밀번호가 문자열이 아니면 401", async () => {
    expect((await login(req('{"password":["testpassword123"]}', "10.0.1.3"))).status).toBe(401);
  });

  it("로그인: 올바른 비밀번호는 여전히 200", async () => {
    expect((await login(req('{"password":"testpassword123"}', "10.0.1.4"))).status).toBe(200);
  });

  it("글 생성: JSON 아님 → 400", async () => {
    expect((await createEntry(req("not-json"))).status).toBe(400);
  });

  it("글 수정: JSON 아님 → 400", async () => {
    expect((await updateEntry(req("not-json"), slugParams)).status).toBe(400);
  });

  it("글 수정: sha 없음 → 400 (GitHub 호출 전)", async () => {
    expect((await updateEntry(req('{"frontmatter":{},"content":""}'), slugParams)).status).toBe(400);
  });

  it("글 삭제: 빈 본문 → 400", async () => {
    expect((await deleteEntry(req(undefined), slugParams)).status).toBe(400);
  });

  it("글 삭제: sha 없음 → 400 (GitHub 호출 전)", async () => {
    expect((await deleteEntry(req("{}"), slugParams)).status).toBe(400);
  });
});
