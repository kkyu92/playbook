"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

// 쿠키만 지우면 서버 액션이 지금 화면(/admin)을 그대로 다시 그려 로그아웃이 안 된 것처럼 보인다 (cycle 1904).
// 지운 뒤 로그인 화면으로 보낸다.
export async function logout() {
  const cookieStore = await cookies();
  cookieStore.set("admin-token", "", { maxAge: 0, path: "/" });
  redirect("/admin/login");
}
