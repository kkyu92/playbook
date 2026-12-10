/**
 * 보관(archived) entry 로 향하는 connections 판정 + 재배선 계획.
 *
 * 배경 (cycle 1643): cycle 1642 가 공개 화면(연결 카드 포함)에서 archived 를 제외하자,
 * 활성 entry → archived entry 연결 278개가 화면에서 조용히 사라졌다. 원인 2가지:
 *  1. archive 처리 시 inbound 연결을 통합 대상으로 옮기지 않음 (curate 배치들)
 *  2. generate-lesson 의 연결 후보 풀이 archived 를 포함 → 신규 entry 가 계속 archived 에 연결
 * 규칙: 통합 표기("중복 — <slug> 로 통합")가 있으면 최종 공개 대상으로 교체, 없으면 제거.
 * 통합 대상 해석은 src/lib/content.ts getMergedInto / resolveMergeTarget 과 같은 규칙.
 */

import { isArchived } from "./entry-status.mjs";

export { isArchived };

/** archived description 의 "(중복 — <slug> 로 통합" 표기에서 통합 대상 slug. 없으면 null. */
export function getMergedInto(description) {
  const m = description?.match(/중복\s*—\s*([a-z0-9-]+\/[a-z0-9-]+)\s*로 통합/);
  return m ? m[1] : null;
}

/** 연쇄 통합(A→B→C)을 끝까지 따라가 활성 entry slug 반환. 표기 없음·대상 없음·순환이면 null. */
export function resolveMergeTarget(slug, bySlug) {
  const seen = new Set([slug]);
  let target = getMergedInto(bySlug.get(slug)?.frontmatter?.description);
  while (target) {
    const e = bySlug.get(target);
    if (!e || seen.has(target)) return null;
    if (!isArchived(e)) return target;
    seen.add(target);
    target = getMergedInto(e.frontmatter.description);
  }
  return null;
}

/** 연결 후보 풀 — archived 제외 활성 slug. 신규 entry 가 무덤에 연결되는 것을 막는다. */
export function activeSlugs(entries) {
  return entries.filter((e) => !isArchived(e)).map((e) => e.slug);
}

/** 활성 entry → archived entry 연결 목록 [{ from, to }] */
export function findArchivedLinks(entries) {
  const archived = new Set(entries.filter(isArchived).map((e) => e.slug));
  const out = [];
  for (const e of entries) {
    if (isArchived(e)) continue;
    for (const t of e.frontmatter.connections || []) {
      if (archived.has(t)) out.push({ from: e.slug, to: t });
    }
  }
  return out;
}

/**
 * frontmatter 의 한 줄 배열 `connections: [...]` 만 교체 (나머지 frontmatter 서식 보존).
 * 여러 줄 YAML 목록 등 한 줄 형식이 아니면 null — 호출측이 skip 으로 보고한다.
 */
export function replaceConnectionsLine(raw, connections) {
  const fm = raw.match(/^---\n([\s\S]*?)\n---\n/);
  if (!fm) return null;
  const lineRe = /^connections:\s*\[.*\]\s*$/m;
  const hits = fm[1].match(new RegExp(lineRe.source, "gm"));
  if (!hits || hits.length !== 1) return null;
  const newFm = fm[1].replace(lineRe, `connections: [${connections.join(", ")}]`);
  return raw.replace(fm[1], () => newFm);
}

/**
 * 재배선 계획. 활성 entry 마다 archived 연결을 통합 대상으로 교체(순서 유지, 중복·자기참조 제거)
 * 하거나 제거한다. 교체만 하므로 연결 수는 늘지 않는다 (MAX_CONNECTIONS cap 안전).
 *
 * @returns {Array<{ slug, before, after, replaced: Array<{from,to}>, dropped: string[] }>}
 */
export function planArchivedLinkRewire(entries) {
  const bySlug = new Map(entries.map((e) => [e.slug, e]));
  const plans = [];
  for (const e of entries) {
    if (isArchived(e)) continue;
    const before = e.frontmatter.connections || [];
    if (!before.some((t) => isArchived(bySlug.get(t)))) continue;
    const after = [];
    const replaced = [];
    const dropped = [];
    for (const t of before) {
      let next = t;
      if (isArchived(bySlug.get(t))) {
        next = resolveMergeTarget(t, bySlug);
        if (next && next !== e.slug) replaced.push({ from: t, to: next });
        else { dropped.push(t); continue; }
      }
      if (!after.includes(next)) after.push(next);
    }
    plans.push({ slug: e.slug, before, after, replaced, dropped });
  }
  return plans;
}
