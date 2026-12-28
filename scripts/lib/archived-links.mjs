/**
 * 보관(archived) entry 로 향하는 connections 판정 + 재배선 계획.
 *
 * 배경 (cycle 1643): cycle 1642 가 공개 화면(연결 카드 포함)에서 archived 를 제외하자,
 * 활성 entry → archived entry 연결 278개가 화면에서 조용히 사라졌다. 원인 2가지:
 *  1. archive 처리 시 inbound 연결을 통합 대상으로 옮기지 않음 (curate 배치들)
 *  2. generate-lesson 의 연결 후보 풀이 archived 를 포함 → 신규 entry 가 계속 archived 에 연결
 * 규칙: 통합 표기("중복 — <slug> 로 통합")가 있으면 최종 공개 대상으로 교체, 없으면 제거.
 * 통합 대상 해석은 src/lib/content.ts resolveMergeTarget 과 같은 규칙 (getMergedInto 는 content.ts 가 이 파일 것을 그대로 쓴다).
 */

import { isArchived } from "./entry-status.mjs";

export { isArchived };

/**
 * archived description 의 "(중복 — <slug> 로 통합" 표기에서 통합 대상 slug. 없으면 null.
 * src/lib/content.ts 도 이 함수를 그대로 쓴다 (정규식 2벌이던 것을 cycle 1985 에 하나로).
 *
 * 손으로 쓰는 표기라 조사·덧붙임이 섞인다 (cycle 1985 실측 — 391편 중 2편이 못 읽혀 통합 안내·연결 재배선에서 빠짐):
 *  - 받침 뒤 "으로 통합" (…-calibration 으로 통합)
 *  - slug 뒤 설명 (…-runbook Phase 4 로 통합)
 * slug 는 바로 뒤가 slug 문자가 아니어야 끝난 것으로 본다 (앞부분만 잘라 잡는 것 방지).
 */
export function getMergedInto(description) {
  const m = description?.match(/중복\s*—\s*([a-z0-9-]+\/[a-z0-9-]+)(?![a-z0-9/-])[^()]*?\s*으?로\s*통합/);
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

/**
 * 통합을 받은 entry → 그 entry 를 직접 가리키는 archived slug 목록 (Map).
 * 이런 entry 를 보관할 때 통합 표기를 안 남기면 가리키던 archived 들의 연쇄가 끊긴다
 * (cycle 1721: 보관 3건 중 1건이 cycle 1638 흡수 이력이 있어 vitest 에서야 잡힘).
 */
export function absorbedBy(entries) {
  const out = new Map();
  for (const e of entries) {
    if (!isArchived(e)) continue;
    const t = getMergedInto(e.frontmatter?.description);
    if (!t) continue;
    if (!out.has(t)) out.set(t, []);
    out.get(t).push(e.slug);
  }
  return out;
}

/**
 * 통합 표기가 있는데 활성 entry 까지 이어지지 않는 archived 목록 [{ slug, target, reason }].
 * 옛 링크가 이 archived 로 오면 통합 대상 안내 없이 끝난다. tests/content-archived.test.ts 와 같은 조건을
 * lint 단계에서 먼저 보여준다.
 */
export function findBrokenMergeChains(entries) {
  const bySlug = new Map(entries.map((e) => [e.slug, e]));
  const out = [];
  for (const e of entries) {
    if (!isArchived(e)) continue;
    const target = getMergedInto(e.frontmatter?.description);
    if (!target || resolveMergeTarget(e.slug, bySlug)) continue;
    const seen = new Set([e.slug]);
    let cur = target;
    let reason;
    for (;;) {
      const t = bySlug.get(cur);
      if (!t) { reason = `${cur} 없음`; break; }
      if (seen.has(cur)) { reason = `${cur} 에서 순환`; break; }
      seen.add(cur);
      const next = getMergedInto(t.frontmatter?.description);
      if (!next) { reason = `${cur} 가 통합 표기 없이 보관됨`; break; }
      cur = next;
    }
    out.push({ slug: e.slug, target, reason });
  }
  return out;
}

/** 연결 후보 풀 — archived 제외 활성 slug. 신규 entry 가 무덤에 연결되는 것을 막는다. */
export function activeSlugs(entries) {
  return entries.filter((e) => !isArchived(e)).map((e) => e.slug);
}

/**
 * 생성 차단 (gap-pull) 의 비교 대상 — 활성 entry + 다른 글로 통합돼 보관된 entry (cycle 1765).
 *
 * 활성만 비교하면 통합할수록 차단이 약해진다: 15편을 1편으로 합치면 비교할 글이 15개에서 1개로 줄고,
 * 새로 쓴 통합 글은 원래 글들과 말이 달라 최근접으로 안 잡힌다. 실측 (2026-12-18, slug + 본문 차단을
 * 함께 적용, 통합된 gap-pull 글 172편을 하나씩 새 후보로 놓고 재현): 활성만 131편 차단 (76%),
 * 통합된 글 포함 162편 (94%). 계획·의사결정 묶음은 17편 중 3 → 15편, 도구 사용 묶음은 15편 중 3 → 8편.
 * 활성 gap-pull 163편에 적용하면 31편이 새로 걸린다. 16편은 걸린 글을 흡수한 통합 글 자신이고,
 * 나머지 15편은 제목만 봤다 (본문 확인 안 함) — 새 오차단의 상한 15편 (9%). idf 가 바뀌어 6편은 풀린다.
 * 통합 표기 없는 보관 글은 뺀다 — 보관 이유가 중복이 아닐 수 있다.
 * 통합 표기 문구는 비교에서 지운다 (보관 글끼리만 공유하는 말이라 점수를 왜곡).
 */
export function duplicatePool(entries) {
  const out = [];
  for (const e of entries) {
    if (!isArchived(e)) out.push(e);
    else if (getMergedInto(e.frontmatter?.description)) {
      const description = e.frontmatter.description.replace(/\s*\(중복\s*—[^)]*\)/g, "");
      out.push({ ...e, frontmatter: { ...e.frontmatter, description } });
    }
  }
  return out;
}

/** 활성 entry → archived entry 연결 목록 [{ from, to }] */
/**
 * connections 에 자기 slug 가 든 활성 엔트리 (cycle 1822). 글 화면은 이 링크를 관련 엔트리 카드로 그리지 않지만,
 * 이전 lint 는 자기 링크만 있는 글을 "연결 있음" 으로 보고 Isolated 에서 빼 --strict 를 통과시켰다.
 * 자동 경로 (pick-connections · fix-archived-links · 편집기) 는 모두 자기 자신을 빼므로 손 편집 유입 가드.
 * only = 자기 링크 말고 다른 연결이 없음 (실제로는 고립).
 */
export function findSelfLinks(entries) {
  const out = [];
  for (const e of entries) {
    if (isArchived(e)) continue;
    const conns = e.frontmatter.connections || [];
    if (!conns.includes(e.slug)) continue;
    out.push({ slug: e.slug, only: conns.every((t) => t === e.slug) });
  }
  return out;
}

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
 * frontmatter 의 connections 를 교체 (나머지 frontmatter 서식 보존).
 *  - 한 줄 배열 `connections: [...]` → 한 줄 배열로
 *  - 블록 목록 (`connections:` 다음 줄부터 `- slug`, 접힌 스칼라 `- >-` 포함) → 같은 들여쓰기의 블록 목록으로
 * connections 키가 없거나 2개 이상이거나 그 외 서식이면 null — 호출측이 skip 으로 보고한다.
 * (cycle 1708: 블록형 43개 파일이 매번 skip 되어 수동 교체하던 gap 해소)
 */
export function replaceConnectionsLine(raw, connections) {
  const fm = raw.match(/^---\n([\s\S]*?)\n---\n/);
  if (!fm) return null;
  const keys = fm[1].match(/^connections:.*$/gm);
  if (!keys || keys.length !== 1) return null;
  let newFm;
  if (/^\s*connections:\s*\[.*\]\s*$/.test(keys[0])) {
    newFm = fm[1].replace(/^connections:\s*\[.*\]\s*$/m, () => `connections: [${connections.join(", ")}]`);
  } else if (/^connections:\s*$/.test(keys[0])) {
    // 키 다음 줄부터, 목록 항목(`- `)이거나 들여쓴 이어짐 줄인 동안이 블록
    const blockRe = /^connections:[ \t]*\n((?:(?:[ \t]*-[ \t]|[ \t]+\S).*(?:\n|$))+)/m;
    const m = fm[1].match(blockRe);
    if (!m) return null;
    const indent = m[1].match(/^([ \t]*)-/)?.[1];
    if (indent === undefined) return null;
    const tail = m[1].endsWith("\n") ? "\n" : "";
    const block = `connections:\n${connections.map((c) => `${indent}- ${c}`).join("\n")}${tail}`;
    newFm = fm[1].replace(blockRe, () => block);
  } else {
    return null;
  }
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
