import Link from "next/link";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { verifyToken } from "@/lib/auth";
import { logout } from "./actions";

export const metadata: Metadata = {
  title: "Admin",
  robots: "noindex, nofollow",
};

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // 로그인 화면도 이 레이아웃을 쓴다 — 로그인 전에는 로그아웃 버튼을 그리지 않는다 (cycle 1904)
  const token = (await cookies()).get("admin-token")?.value;
  const signedIn = !!token && (await verifyToken(token));

  return (
    <div className="min-h-screen bg-bg">
      <header className="border-b border-border bg-surface/80 backdrop-blur-sm sticky top-0 z-50">
        <div className="mx-auto max-w-5xl flex items-center justify-between px-6 h-14">
          <div className="flex items-center gap-4">
            <Link
              href="/admin"
              className="font-display text-lg font-bold text-text"
            >
              Admin
            </Link>
            <Link
              href="/"
              className="text-sm text-muted hover:text-text transition-colors"
            >
              사이트로 돌아가기
            </Link>
          </div>
          {signedIn && <LogoutButton />}
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-6 py-8">{children}</main>
    </div>
  );
}

function LogoutButton() {
  return (
    <form action={logout}>
      <button
        type="submit"
        className="text-sm text-muted hover:text-error transition-colors"
      >
        로그아웃
      </button>
    </form>
  );
}
