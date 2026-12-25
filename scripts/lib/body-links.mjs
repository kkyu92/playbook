/**
 * 본문 내부 링크 검사 — 브라우저가 실제로 푸는 방식(new URL)으로 링크를 풀어 404 가 나는 것을 찾는다.
 *
 * 배경 (cycle 1829): 본문 링크 1254개 중 46개가 404 였다. 위키 글 URL 은 `/wiki/<category>/<slug>`
 * (끝 슬래시 없음) 이라 상대 링크 `context-engineering/foo` 는 `/wiki/context-engineering/context-engineering/foo`,
 * `./foo` 는 "글과 같은 카테고리의 foo" 로 풀린다. 생성 LLM 이 connections 표기(`category/slug`) 를 그대로
 * 본문 링크에 쓰거나 다른 카테고리 글을 `./` 로 가리켜 생긴 결함이다. connections 는 lint 가 검사했지만
 * 본문 링크는 검사가 없어 화면에서만 깨져 있었다.
 */

import { stripFences, splitFences } from "./md-fences.mjs";

const BASE = "https://hub.invalid";
/** 위키 밖의 앱 경로 (src/app) — 이 접두사로 풀리는 링크는 검사하지 않는다 */
const APP_ROUTES = ["/projects", "/timeline", "/dashboard", "/harness-journal", "/admin", "/feed.xml", "/api"];

/** 코드 블록·인라인 코드를 뺀 본문에서 내부 링크 href 목록 */
export function extractInternalHrefs(body) {
  const text = stripFences(body || "").replace(/`[^`\n]*`/g, "");
  const out = [];
  for (const m of text.matchAll(/\]\(([^)\s]+)(?:\s+"[^"]*")?\)|href=["']([^"']+)["']/g)) {
    const href = m[1] || m[2];
    if (/^[a-z][a-z0-9+.-]*:/i.test(href) || href.startsWith("#") || href.startsWith("//")) continue;
    out.push(href);
  }
  return out;
}

/** 글 `fromSlug` 의 화면에서 href 를 눌렀을 때 도착하는 경로 (pathname, decode 됨) */
export function resolveHref(fromSlug, href) {
  return decodeURIComponent(new URL(href, `${BASE}/wiki/${fromSlug}`).pathname);
}

function targetOf(pathname, slugSet) {
  if (pathname === "/wiki" || pathname === "/wiki/") return { ok: true };
  if (APP_ROUTES.some((r) => pathname === r || pathname.startsWith(`${r}/`))) return { ok: true };
  if (!pathname.startsWith("/wiki/")) return { ok: false };
  const slug = pathname.slice("/wiki/".length).replace(/\/$/, "").replace(/\.mdx?$/, "");
  return { ok: slugSet.has(slug) && !pathname.endsWith(".mdx") && !pathname.endsWith(".md"), slug };
}

/**
 * 링크가 가리키려던 글 추정 — href 의 마지막 두 조각(category/slug) 이 있으면 그것, 아니면 slug 이름이
 * 유일하게 일치하는 글. 못 찾거나 여러 개면 null.
 */
export function guessTarget(href, slugSet, byBase) {
  const clean = href.split(/[?#]/)[0].replace(/\/$/, "").replace(/\.mdx?$/, "");
  const parts = clean.split("/").filter((p) => p && p !== "." && p !== ".." && p !== "wiki");
  if (parts.length >= 2) {
    const pair = parts.slice(-2).join("/");
    if (slugSet.has(pair)) return pair;
  }
  const hits = byBase.get(parts.at(-1)) ?? [];
  return hits.length === 1 ? hits[0] : null;
}

/**
 * 깨진 본문 링크 [{ slug, href, resolved, fix }]. fix 는 바꿀 절대 경로(`/wiki/<slug>`, 앵커 보존) 또는 null.
 * journal 은 append-only 라 제외한다.
 */
export function findBrokenBodyLinks(entries) {
  const slugSet = new Set(entries.map((e) => e.slug));
  const byBase = new Map();
  for (const s of slugSet) {
    const b = s.split("/").at(-1);
    byBase.set(b, [...(byBase.get(b) ?? []), s]);
  }
  const out = [];
  for (const e of entries) {
    if (e.slug.startsWith("journal/")) continue;
    for (const href of extractInternalHrefs(e.body)) {
      const resolved = resolveHref(e.slug, href);
      if (targetOf(resolved, slugSet).ok) continue;
      const target = guessTarget(href, slugSet, byBase);
      const hash = href.includes("#") ? href.slice(href.indexOf("#")) : "";
      out.push({ slug: e.slug, href, resolved, fix: target ? `/wiki/${target}${hash}` : null });
    }
  }
  return out;
}

/** 본문의 `](href)` / `href="href"` 를 fix 로 교체한 새 본문 (코드 블록 안은 건드리지 않음) */
export function applyBodyLinkFixes(raw, fixes) {
  const segments = splitFences(raw);
  let replaced = 0;
  const next = segments
    .map((seg, i) => {
      if (i % 2 === 1) return seg;
      let s = seg;
      for (const { href, fix } of fixes) {
        const esc = href.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        s = s.replace(new RegExp(`\\]\\(${esc}(\\s+"[^"]*")?\\)`, "g"), (_m, title = "") => {
          replaced++;
          return `](${fix}${title})`;
        });
        s = s.replace(new RegExp(`href=(["'])${esc}\\1`, "g"), (_m, q) => {
          replaced++;
          return `href=${q}${fix}${q}`;
        });
      }
      return s;
    })
    .join("");
  return { text: next, replaced };
}
