/**
 * ui-smoke --entry 값 해석 — 어떤 형태로 넘겨도 "/wiki/<category>/<slug>" 로 맞추고,
 * 검사 대상이 될 수 있는 글인지 미리 확인한다.
 *
 * 배경 (cycle 1824): 앞 슬래시 없이 `--entry wiki/x/y` 를 넘기면 BASE 와 그대로 붙어
 * `http://localhost:3457wiki/x/y` 가 되어 원인 안내 없이 죽었다. 또 기본 대상 글이 통합으로
 * 보관되거나 Mermaid 가 빠지면 "Mermaid 가 그려진다" 가 화면 문제처럼 ❌ 로만 보였다.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { isArchivedStatus } from "./entry-status.mjs";

/** "/wiki/a/b", "wiki/a/b", "a/b", "/a/b/" → { path: "/wiki/a/b", category, slug } 또는 { error } */
export function normalizeEntryPath(input) {
  const rest = String(input ?? "").trim().replace(/^\/+|\/+$/g, "").replace(/^wiki\//, "");
  const parts = rest.split("/").filter(Boolean);
  if (parts.length !== 2) {
    return { error: `--entry 는 <category>/<slug> 형태여야 합니다 (받은 값: "${input}")` };
  }
  const [category, slug] = parts;
  return { path: `/wiki/${category}/${slug}`, category, slug };
}

/** 정규화 + content/ 의 실제 글 확인. 실패 시 { error } */
export function resolveEntry(input, contentDir) {
  const n = normalizeEntryPath(input);
  if (n.error) return n;
  const file = join(contentDir, n.category, `${n.slug}.mdx`);
  if (!existsSync(file)) return { error: `글이 없습니다: ${file}` };
  const src = readFileSync(file, "utf8");
  const status = src.match(/^---\n[\s\S]*?^status:\s*["']?([\w-]+)/m)?.[1];
  if (isArchivedStatus(status)) return { error: `보관된 글입니다 (status: archived): ${file} — 다른 글을 --entry 로 지정하세요` };
  if (!/^```mermaid\s*$/m.test(src)) return { error: `Mermaid 블록이 없는 글입니다: ${file} — Mermaid 검사 대상으로 쓸 수 없습니다` };
  return { ...n, file };
}

/**
 * 퀴즈가 달린, 보관되지 않은 글 하나 — "/wiki/<category>/<slug>" 또는 null (cycle 1970).
 * 퀴즈 글은 4편뿐이라 고정 경로로 두면 보관·통합 때 검사가 조용히 빠진다.
 */
export function findQuizEntry(contentDir) {
  for (const category of readdirSync(contentDir, { withFileTypes: true })) {
    if (!category.isDirectory()) continue;
    for (const name of readdirSync(join(contentDir, category.name)).sort()) {
      if (!name.endsWith(".mdx")) continue;
      const fm = readFileSync(join(contentDir, category.name, name), "utf8").match(/^---\n([\s\S]*?)\n---/)?.[1] ?? "";
      if (!/^quiz:\s*$/m.test(fm)) continue;
      if (isArchivedStatus(fm.match(/^status:\s*["']?([\w-]+)/m)?.[1])) continue;
      return `/wiki/${category.name}/${name.slice(0, -4)}`;
    }
  }
  return null;
}
