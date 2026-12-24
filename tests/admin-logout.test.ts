import { beforeEach, describe, expect, it, vi } from "vitest";

const set = vi.fn();
const redirect = vi.fn(() => {
  throw new Error("NEXT_REDIRECT");
});

vi.mock("next/headers", () => ({ cookies: async () => ({ set }) }));
vi.mock("next/navigation", () => ({ redirect }));

describe("admin logout 서버 액션", () => {
  beforeEach(() => {
    set.mockClear();
    redirect.mockClear();
  });

  it("인증 쿠키를 지운다", async () => {
    const { logout } = await import("../src/app/admin/actions");
    await expect(logout()).rejects.toThrow("NEXT_REDIRECT");
    expect(set).toHaveBeenCalledWith("admin-token", "", { maxAge: 0, path: "/" });
  });

  it("지운 뒤 로그인 화면으로 보낸다 — 안 보내면 /admin 이 그대로 다시 그려진다 (cycle 1904)", async () => {
    const { logout } = await import("../src/app/admin/actions");
    await expect(logout()).rejects.toThrow("NEXT_REDIRECT");
    expect(redirect).toHaveBeenCalledWith("/admin/login");
    expect(set.mock.invocationCallOrder[0]).toBeLessThan(redirect.mock.invocationCallOrder[0]);
  });
});
