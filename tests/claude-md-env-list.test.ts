// CLAUDE.md "## 환경변수" 목록은 손으로 쓴 목록이라 코드와 어긋나기 쉽다.
// cycle 1910 실물 대조: src/lib/rate-limit.ts 가 읽는 KV_REST_API_URL/TOKEN 이 목록에 없었음.
// src/ 가 읽는 서버 환경변수(Vercel 에 직접 넣어야 하는 것)가 모두 목록에 있는지 확인한다.
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(__dirname, "..");
// 플랫폼이 넣어 주는 값 / 빌드 공개 값은 목록 대상 아님
const IGNORE = new Set(["NODE_ENV"]);

function walk(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const p = path.join(dir, d.name);
    if (d.isDirectory()) return d.name === "generated" ? [] : walk(p);
    return /\.(ts|tsx)$/.test(d.name) ? [p] : [];
  });
}

export function collectEnvNames(source: string): string[] {
  const names = new Set<string>();
  for (const m of source.matchAll(/process\.env\.([A-Z][A-Z0-9_]*)/g)) names.add(m[1]);
  for (const m of source.matchAll(/process\.env\[\s*["']([A-Z][A-Z0-9_]*)["']\s*\]/g)) names.add(m[1]);
  // src/lib/auth.ts 의 getEnv("NAME", min) 형태
  for (const m of source.matchAll(/\bgetEnv\(\s*["']([A-Z][A-Z0-9_]*)["']/g)) names.add(m[1]);
  return [...names].filter((n) => !IGNORE.has(n) && !n.startsWith("NEXT_PUBLIC_"));
}

function envSection(md: string): string {
  const start = md.indexOf("## 환경변수");
  if (start < 0) return "";
  const rest = md.slice(start + 1);
  const end = rest.search(/\n## /);
  return end < 0 ? rest : rest.slice(0, end);
}

describe("CLAUDE.md 환경변수 목록", () => {
  it("collectEnvNames 가 세 가지 읽기 형태를 모두 잡는다", () => {
    const src = `process.env.A_ONE; process.env["B_TWO"]; getEnv("C_THREE", 8); process.env.NODE_ENV; process.env.NEXT_PUBLIC_X`;
    expect(collectEnvNames(src).sort()).toEqual(["A_ONE", "B_TWO", "C_THREE"]);
  });

  it("src/ 가 읽는 서버 환경변수가 모두 목록에 있다", () => {
    const section = envSection(fs.readFileSync(path.join(ROOT, "CLAUDE.md"), "utf8"));
    expect(section).not.toBe("");
    const used = new Set(walk(path.join(ROOT, "src")).flatMap((f) => collectEnvNames(fs.readFileSync(f, "utf8"))));
    const missing = [...used].filter((n) => !new RegExp(`\\b${n}\\b`).test(section)).sort();
    expect(missing).toEqual([]);
  });
});
