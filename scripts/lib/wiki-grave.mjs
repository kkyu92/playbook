/**
 * 위키 무덤 후보 판정 — lint-content.mjs 의 Stale / JIT Unused / Grave 섹션 공용 로직.
 *
 * 배경 (cycle 1640): Stale 862건 · JIT Unused 700건 은 전체 1131건의 60~76% 라
 * curate 가 "무엇을 정리할지" 결정 못 하는 신호였음. 원인 2가지:
 *  1. archived (이미 통합/퇴역) + journal·reports (순차 읽기 시리즈) 가 섞여 있었음
 *     → Stale 78건, Unused 58건이 구조적 노이즈.
 *  2. 단일 축 경보 — confidence 낮음 / 검색 0회 각각은 정상 상태일 수 있음
 *     (memory: lazy enrichment — confidence 1 draft 도 검색되면 살아있음).
 * Grave = 세 축 교집합: stale (confidence<3, N일+) ∧ JIT hit 0 ∧ inbound connections 0.
 * inbound 0 기준인 이유: 다른 entry 가 참조 중이면 archive 시 connections redirect 연쇄 작업이 필요
 * (cycle 1638 통합 사례). inbound 0 = 바로 archive 해도 그래프가 안 깨지는 집합.
 */

import { isArchived } from "./entry-status.mjs";

export { isArchived };
export const isSeriesEntry = (e) =>
  e.slug.startsWith("journal/") || e.slug.startsWith("reports/") || Boolean(e.frontmatter.series);

export function daysSince(dateStr, now = Date.now()) {
  if (!dateStr) return Infinity;
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return Infinity;
  return Math.floor((now - d.getTime()) / 86400000);
}

/** 그래프 정리 대상 entry 만 — archived / journal / reports / series 제외 */
export function curatableEntries(entries) {
  return entries.filter((e) => !isArchived(e) && !isSeriesEntry(e));
}

export function inboundCounts(entries) {
  const counts = {};
  for (const e of entries) {
    if (isArchived(e)) continue; // archived 가 거는 링크는 살아있는 참조가 아님
    for (const t of e.frontmatter.connections || []) {
      if (t !== e.slug) counts[t] = (counts[t] || 0) + 1;
    }
  }
  return counts;
}

/**
 * 기준일 = last_verified, 없으면 date (cycle 1937). 대시보드(coverage-analyzer)·위키 계약
 * (agentic-wiki-confidence-lifecycle "last_verified > 30일") 과 같은 기준. 예전엔 date 만 봐서
 * 12-17 에 실측 사례를 보강하고 last_verified 를 갱신한 글이 "250일 전" Stale 상위 2위에 남았다 —
 * JIT hit·inbound 가 0 이면 Grave 로 archive 될 수 있었다.
 */
export function findStale(entries, { staleDays, now = Date.now() }) {
  return curatableEntries(entries)
    .map((e) => ({ slug: e.slug, confidence: e.frontmatter.confidence || 1, days: daysSince(e.frontmatter.last_verified || e.frontmatter.date, now) }))
    .filter((s) => s.confidence < 3 && s.days > staleDays);
}

/**
 * 카테고리 이동으로 옛 경로에 남은 hit 를 지금 경로로 옮겨 센다 (cycle 1865).
 * search.mjs 는 검색 시점의 slug 로 기록하므로, harness-engineering/ 해체 같은 이동 뒤
 * 옮겨진 글 16편의 hit 가 옛 키에 남아 "한 번도 안 걸림" 으로 무덤 판정됐다.
 * 파일 이름(마지막 경로 조각)이 지금 글 하나와만 맞을 때만 옮긴다 — 같은 이름이 둘 이상이면
 * 어느 쪽인지 모르므로 그대로 둔다. solutions/·retros/ 처럼 content 밖 키는 그대로 남는다.
 */
export function resolveMovedHits(hits, currentSlugs) {
  if (!hits) return hits;
  const current = new Set(currentSlugs);
  const byName = new Map();
  for (const s of current) {
    const name = s.slice(s.lastIndexOf("/") + 1);
    byName.set(name, byName.has(name) ? null : s);
  }
  const out = {};
  for (const [key, count] of Object.entries(hits)) {
    const target = current.has(key) ? key : byName.get(key.slice(key.lastIndexOf("/") + 1)) || key;
    out[target] = (out[target] || 0) + count;
  }
  return out;
}

export function findUnused(entries, rawHits, { unusedDays, now = Date.now() }) {
  const hits = resolveMovedHits(rawHits, entries.map((e) => e.slug));
  return curatableEntries(entries)
    .map((e) => ({ slug: e.slug, days: daysSince(e.frontmatter.date, now), count: hits[e.slug] || 0 }))
    .filter((e) => e.days >= unusedDays && e.count === 0)
    .map(({ slug, days }) => ({ slug, days }));
}

/** stale ∧ unused ∧ inbound 0 — hits 가 null (통계 부족/파일 없음) 이면 판정 불가 → [] */
export function findGraveCandidates(entries, hits, { staleDays, unusedDays, now = Date.now() }) {
  if (!hits) return [];
  const unused = new Set(findUnused(entries, hits, { unusedDays, now }).map((u) => u.slug));
  const inbound = inboundCounts(entries);
  return findStale(entries, { staleDays, now })
    .filter((s) => unused.has(s.slug) && !inbound[s.slug])
    .sort((a, b) => b.days - a.days);
}

/**
 * 잘림 잔여 — 생성 글(scout / gap-pull) 인데 생성기가 반드시 쓰게 하는 두 소절
 * (`## 트레이드오프` · `## 실전 체크리스트`, 2026-04-22 부터 필수) 이 둘 다 없고 아직 손보지 않은 (confidence 1) 글.
 *
 * 배경 (cycle 1879): cycle 1669 가 본문이 잘린 글 67건의 미완 소절만 잘라내고
 * "남은 본문 500자+ · 헤딩 1개+" 면 살렸다 (500자는 생성 검사의 하한을 그대로 가져온 값).
 * 그중 37건이 두 소절 없이 남았고, 7건은 도입부 + 첫 소절뿐인 1~2KB 글이었다 —
 * 제목은 "안전 게이트 & 컨트롤 룸" 인데 게이트 정의 한 문단에서 끝나는 식.
 * 문장이 끝나 있어 Malformed Body (detectTruncatedBody) 는 못 잡는다.
 * 손으로 다시 쓴 통합 글은 confidence 2 로 올리므로 제외된다.
 * 짧은 순 — 짧을수록 보관 후보, 길면 두 소절만 보강.
 */
export const GENERATED_SOURCES = new Set(["scout", "gap-pull"]);
const REQUIRED_SECTION = /^#{2,3}\s.*(트레이드오프|체크리스트)/m;

export function findTruncatedRemnants(entries) {
  return curatableEntries(entries)
    .filter((e) => GENERATED_SOURCES.has(e.frontmatter.source) && (e.frontmatter.confidence || 1) < 2)
    .filter((e) => !REQUIRED_SECTION.test(e.body || ""))
    .map((e) => ({ slug: e.slug, chars: (e.body || "").trim().length }))
    .sort((a, b) => a.chars - b.chars);
}
