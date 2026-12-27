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

/**
 * 위키 밖 문서(커맨드·solutions·공유 규칙 등)의 `/wiki/...` 링크 검사 (cycle 1958).
 *
 * 배경: `.claude/commands` 의 curate-inbound·cross-session-review·wt-branch 가 출처로 건
 * `/wiki/harness-engineering/harness-journal-0NN-*` 5개는 이 저장소에 한 번도 없던 글이었다 (다른 저장소
 * 기록을 옮겨 오며 링크만 남음). 에이전트가 커맨드를 따라 그 글을 찾으면 404 — findBrokenBodyLinks 는
 * content/ 글만 봐서 잡지 못했다. 위키 밖 문서의 상대 링크는 파일 기준이라 여기선 `/wiki/` 절대 링크만 본다.
 *
 * docs: [{ path, body }] / slugs: 위키 글 slug 목록. 반환 [{ path, href, fix }]
 */
export function findBrokenDocLinks(docs, slugs) {
  const slugSet = new Set(slugs);
  const byBase = new Map();
  for (const s of slugSet) {
    const b = s.split("/").at(-1);
    byBase.set(b, [...(byBase.get(b) ?? []), s]);
  }
  const out = [];
  for (const d of docs) {
    for (const href of extractInternalHrefs(d.body)) {
      if (!href.startsWith("/wiki/")) continue;
      if (targetOf(resolveHref("x/y", href), slugSet).ok) continue;
      const target = guessTarget(href, slugSet, byBase);
      const hash = href.includes("#") ? href.slice(href.indexOf("#")) : "";
      out.push({ path: d.path, href, fix: target ? `/wiki/${target}${hash}` : null });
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

/**
 * 본문 앵커 검사 (cycle 1941) — `#제목` 링크가 실제 화면의 제목 id 와 맞는지.
 *
 * 화면에서 제목 id 는 서버가 아니라 목차(src/components/toc.tsx) 가 붙인다: `.prose-custom` 안 h2·h3 의
 * textContent 를 src/lib/heading-ids.ts 로 바꾼 값. 그래서 h1·h4 이하에는 id 가 없고, 하이픈·밑줄도 지워진다
 * (GitHub 식 `#self-hosted` 는 `#selfhosted` 가 아니면 안 움직인다). 이전에는 extractInternalHrefs 가 `#` 를
 * 건너뛰고 resolveHref 가 앵커를 떼서, 제목이 바뀌거나 철자가 틀린 앵커가 모든 검사를 통과했다.
 */

/** src/lib/heading-ids.ts headingIds 와 같은 규칙 (tests/heading-ids.test.ts 가 두 쪽 결과 일치 확인) */
export function headingIds(texts) {
  const used = new Set();
  return texts.map((text) => {
    const base = text.toLowerCase().replace(/[^a-z0-9가-힣\s]/g, "").replace(/\s+/g, "-") || "section";
    let id = base;
    for (let n = 2; used.has(id); n++) id = `${base}-${n}`;
    used.add(id);
    return id;
  });
}

/** 제목 마크다운 → 화면 textContent (링크·이미지·코드·태그 표기를 벗긴 글자) */
function headingPlainText(md) {
  return md
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/<(https?:[^>\s]+)>/g, "$1")
    .replace(/<\/?[A-Za-z][^>]*>/g, "")
    .replace(/`([^`]*)`/g, "$1")
    .replace(/\\([!-/:-@[-`{-~])/g, "$1");
}

/**
 * 본문의 h2·h3 제목 글자 (화면 순서). 코드 블록 안은 뺀다. 인용문·목록 안 제목과 밑줄(---) 제목 포함.
 * 화면은 MDX 로 컴파일하고 MDX 는 들여쓴 코드 블록이 없다 — 4칸 들여쓴 `## x` 도 제목이다.
 */
export function headingTexts(body) {
  const lines = stripFences(body || "").split("\n");
  const out = [];
  let para = []; // 지금 이어지는 단락 줄 (밑줄 제목 후보). 목록·인용문 안 단락은 후보가 아니다
  let plain = false;
  for (const raw of lines) {
    const container = /^ {0,3}(?:>|[-*+]\s|\d+[.)]\s)/.test(raw);
    const line = raw.replace(/^ {0,3}(?:>\s?)*/, "").replace(/^(?:[-*+]|\d+[.)])\s+/, "");
    if (!raw.trim()) {
      para = [];
      continue;
    }
    const atx = line.match(/^ {0,3}(#{1,6})(?:\s+(.*?))?(?:\s+#+)?\s*$/);
    if (atx) {
      if (atx[1].length === 2 || atx[1].length === 3) out.push(headingPlainText(atx[2] ?? "").trim());
      para = [];
      continue;
    }
    if (/^ {0,3}-+\s*$/.test(raw) && para.length > 0 && plain) {
      out.push(headingPlainText(para.join("\n")).trim());
      para = [];
      continue;
    }
    if (para.length === 0) plain = !container;
    para.push(line.trim());
  }
  return out;
}

/** 본문의 앵커 달린 링크 href (`#x`, `/wiki/a/b#x`, `./b#x`). 외부 링크·코드 안은 뺀다 */
function extractAnchorHrefs(body) {
  const text = stripFences(body || "").replace(/`[^`\n]*`/g, "");
  const out = [];
  for (const m of text.matchAll(/\]\(([^)\s]+)(?:\s+"[^"]*")?\)|href=["']([^"']+)["']/g)) {
    const href = m[1] || m[2];
    if (!href.includes("#") || href.endsWith("#") || /^[a-z][a-z0-9+.-]*:/i.test(href) || href.startsWith("//")) continue;
    out.push(href);
  }
  return out;
}

/** 화면에서 안 움직이는 앵커 [{ slug, href, target, anchor, near }]. 대상 글이 없는 링크는 findBrokenBodyLinks 몫 */
export function findBrokenBodyAnchors(entries) {
  const bySlug = new Map(entries.map((e) => [e.slug, e]));
  const idsCache = new Map();
  const idsOf = (slug) => {
    if (!idsCache.has(slug)) idsCache.set(slug, headingIds(headingTexts(bySlug.get(slug).body)));
    return idsCache.get(slug);
  };
  const slugSet = new Set(bySlug.keys());
  const out = [];
  for (const e of entries) {
    if (e.slug.startsWith("journal/")) continue;
    for (const href of extractAnchorHrefs(e.body)) {
      const url = new URL(href, `${BASE}/wiki/${e.slug}`);
      let anchor;
      try {
        anchor = decodeURIComponent(url.hash.slice(1));
      } catch {
        anchor = url.hash.slice(1);
      }
      const t = targetOf(decodeURIComponent(url.pathname), slugSet);
      if (!t.ok || !t.slug) continue;
      const ids = idsOf(t.slug);
      if (ids.includes(anchor)) continue;
      const loose = anchor.toLowerCase().replace(/[^a-z0-9가-힣]/g, "");
      const near = ids.find((id) => id.replace(/-/g, "") === loose) ?? null;
      out.push({ slug: e.slug, href, target: t.slug, anchor, near });
    }
  }
  return out;
}
