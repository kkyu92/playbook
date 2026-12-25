/**
 * 본문의 백틱 slug 언급 → 위키 링크.
 *
 * 배경 (cycle 1831): 생성 글이 다른 글을 `agents/foo-bar` 나 `foo-bar` 처럼 인라인 코드로 적는다.
 * 화면에서는 눌리지 않는 코드 글씨라 독자가 따라갈 수 없다. 활성 글 79편에 268건 있었고, 그중 32건은
 * 보관(archived)된 글, 19건은 카테고리가 틀리거나 없는 글을 가리켰다. 본문 링크 검사(body-links.mjs)는
 * 링크 문법만 보므로 이 언급은 검사 밖이었다.
 *
 * 규칙: 언급이 가리키는 글을 찾아(category/slug 가 맞으면 그것, 아니면 slug 이름이 유일하게 일치하는 글)
 * 보관 글이면 통합 대상으로 따라간 뒤 `[제목](/wiki/<category>/<slug>)` 로 바꾼다.
 * 보관 글인데 통합 대상이 없거나, `category/slug` 형식인데 그런 글이 없으면 바꾸지 않고 보고만 한다 (target null).
 */

import { isArchived } from "./entry-status.mjs";
import { resolveMergeTarget } from "./archived-links.mjs";

const MENTION_RE = /`((?:[a-z0-9-]+\/)?[a-z0-9]+(?:-[a-z0-9]+)+)`/g;

/** entries 로 언급 해석기 생성. resolve(text, fromSlug) → { target, archived } 또는 null (글 언급 아님) */
export function buildMentionIndex(entries) {
  const bySlug = new Map(entries.map((e) => [e.slug, e]));
  const byBase = new Map();
  for (const s of bySlug.keys()) {
    const b = s.split("/").at(-1);
    byBase.set(b, [...(byBase.get(b) ?? []), s]);
  }
  const categories = new Set([...bySlug.keys()].filter((s) => s.includes("/")).map((s) => s.split("/")[0]));
  function resolve(text, fromSlug) {
    let slug = null;
    if (text.includes("/") && bySlug.has(text)) slug = text;
    else {
      const hits = byBase.get(text.split("/").at(-1)) ?? [];
      if (hits.length === 1) slug = hits[0];
    }
    // 카테고리 접두사가 맞는데 그런 글이 없음 — 지워진 글이나 생성 LLM 이 지어낸 slug
    if (!slug && text.includes("/") && categories.has(text.split("/")[0])) return { target: null, title: null, archived: false };
    if (!slug || slug === fromSlug || slug.startsWith("journal/")) return null;
    const e = bySlug.get(slug);
    if (!isArchived(e)) return { target: slug, title: titleOf(e), archived: false };
    const t = resolveMergeTarget(slug, bySlug);
    if (!t || t === fromSlug) return { target: null, title: null, archived: true, slug };
    return { target: t, title: titleOf(bySlug.get(t)), archived: true };
  }
  return { resolve };
}

/** offset 이 같은 줄의 닫히지 않은 `[` 안 (링크 텍스트) 인지 */
function insideLinkText(str, offset) {
  const lineStart = str.lastIndexOf("\n", offset - 1) + 1;
  const before = str.slice(lineStart, offset);
  return (before.match(/\[/g)?.length ?? 0) > (before.match(/\]/g)?.length ?? 0);
}

function titleOf(e) {
  return String(e?.frontmatter?.title ?? e.slug.split("/").at(-1)).replace(/[[\]]/g, "").replace(/\|/g, "\\|"); // 표 칸 안에서 열 구분자로 읽히지 않게
}

const FENCE_RE = /^[ \t]*(`{3,}|~{3,})/;

/**
 * 본문을 [본문, 코드 블록, 본문, ...] 조각으로 나눈다 (홀수 번째가 코드 블록).
 * 예전엔 ``` 정규식 split 이라 `~~~` 펜스 안 언급을 링크로 바꿔 코드 내용을 깨뜨렸다 (cycle 1928).
 * 닫는 펜스 = 같은 문자·여는 길이 이상·뒤에 다른 글자 없음. 안 닫히면 끝까지 코드.
 */
function splitFences(body) {
  const segs = [""];
  let open = null;
  for (const line of body.split(/(?<=\n)/)) {
    const m = line.match(FENCE_RE);
    if (open) {
      segs[segs.length - 1] += line;
      if (m && m[1][0] === open[0] && m[1].length >= open.length && line.trim() === m[1]) {
        open = null;
        segs.push("");
      }
    } else if (m && !(m[1][0] === "`" && line.slice(line.indexOf(m[1]) + m[1].length).includes("`"))) {
      // 백틱 펜스의 정보 문자열엔 백틱이 올 수 없다 — "```a``` 설명" 같은 줄은 인라인 코드
      open = m[1];
      segs.push(line);
    } else segs[segs.length - 1] += line;
  }
  return segs;
}

/**
 * 코드 블록 밖의 본문에서 글 언급을 링크로 바꾼 결과.
 * 이미 링크 텍스트 안에 있는 언급 (`[\`x\`](...)`) 은 건드리지 않는다.
 * → { text, replaced, unresolved: [mention] }
 */
export function linkSlugMentions(body, fromSlug, index) {
  const segments = splitFences(body ?? "");
  let replaced = 0;
  const unresolved = [];
  const text = segments
    .map((seg, i) => {
      if (i % 2 === 1) return seg;
      return seg.replace(MENTION_RE, (m, inner, offset, str) => {
        if (insideLinkText(str, offset)) return m;
        const r = index.resolve(inner, fromSlug);
        if (!r) return m;
        if (!r.target) {
          unresolved.push(inner);
          return m;
        }
        replaced++;
        return `[${r.title}](/wiki/${r.target})`;
      });
    })
    .join("");
  return { text, replaced, unresolved };
}

/** 활성·비journal 글의 백틱 글 언급 [{ slug, count, unresolved }] — 1건 이상인 글만 */
export function findSlugMentions(entries) {
  const index = buildMentionIndex(entries);
  const out = [];
  for (const e of entries) {
    if (e.slug.startsWith("journal/") || isArchived(e)) continue;
    const { replaced, unresolved } = linkSlugMentions(e.body, e.slug, index);
    if (replaced + unresolved.length > 0) out.push({ slug: e.slug, count: replaced, unresolved });
  }
  return out;
}
