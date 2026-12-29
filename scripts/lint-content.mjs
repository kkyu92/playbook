import fs from "fs";
import path from "path";
import matter from "gray-matter";
import { findMdxFiles, findFilesByExt } from "./lib/fs-helpers.mjs";
import { checkConnectionPrefix } from "./lib/develop-cycle-hub-check.mjs";
import { confidenceFieldErrors, dateFieldErrors, listFieldErrors, quizFieldErrors, sanitizeListFields, seriesFieldErrors, textFieldErrors } from "./lib/frontmatter-lists.mjs";
import { detectCollapsedBody, detectTruncatedBody, normalizeNestedHeadings } from "./lib/mdx-validate.mjs";
import { findNearDuplicatePairs, excludeReviewedPairs, NEAR_DUP_THRESHOLD } from "./lib/entry-dedup.mjs";
import { findSemanticDuplicatePairs, countSemanticBacklog, rankByMergeLikelihood, groupPairsByTopic, findTopicClusters, TOPIC_MIN_MEMBERS, takeWholeGroups, describePair, SEMANTIC_MIN_SCORE } from "./lib/semantic-dup.mjs";
import { daysSince, findStale, findUnused, findGraveCandidates, findTruncatedRemnants } from "./lib/wiki-grave.mjs";
import { isArchived } from "./lib/entry-status.mjs";
import { scanSolutionCategories } from "./lib/solution-scan.mjs";
import { absorbedBy, findArchivedLinks, findSelfLinks, findBrokenMergeChains, planArchivedLinkRewire, replaceConnectionsLine } from "./lib/archived-links.mjs";
import { categoryBreakdown, bulkView } from "./lib/lint-report.mjs";
import { findMissingRawSources, findStaleRawSources } from "./lib/raw-source.mjs";
import { checkArgs } from "./lib/cli-args.mjs";
import { CATEGORIES, NON_KNOWLEDGE_CATEGORIES } from "./lib/categories.mjs";
import { findBrokenBodyLinks, applyBodyLinkFixes, findBrokenBodyAnchors, findBrokenDocLinks } from "./lib/body-links.mjs";
import { buildMentionIndex, linkSlugMentions, findSlugMentions } from "./lib/slug-mentions.mjs";

checkArgs({ flags: ["--full", "--strict", "--fix-orphans", "--fix-archived-links", "--fix-body-links"], usage: "node scripts/lint-content.mjs [--full] [--strict] [--fix-orphans | --fix-archived-links | --fix-body-links]" });

// /lint 의 결정론적 검사 부분.
// 의미 판단 (중복 감지, 패턴 → wiki 승격 권장) 은 Claude 가 /lint 호출 시 추가로 수행.

const CONTENT_DIR = path.join(process.cwd(), "content");
const WORKERS_CONFIG = path.join(process.cwd(), "workers.config.json");
const HITS_FILE = path.join(process.cwd(), "data", "search-hits.json");
const NEAR_DUP_REVIEWED_FILE = path.join(process.cwd(), "data", "near-dup-reviewed.json");
// 위키 밖 문서 중 /wiki/ 링크를 거는 곳 — 에이전트·사람이 따라가는 출처 링크 (prompts/ 는 자리표시 예시라 제외)
const DOC_LINK_DIRS = [".claude/commands", "docs", "shared-rules"];
const DOC_LINK_FILES = ["CLAUDE.md", "TODOS.md"];
function loadLinkDocs() {
  const files = [...DOC_LINK_DIRS.flatMap((d) => findFilesByExt(path.join(process.cwd(), d), ".md")), ...DOC_LINK_FILES.map((f) => path.join(process.cwd(), f)).filter((f) => fs.existsSync(f))];
  return files.map((f) => ({ path: path.relative(process.cwd(), f), body: fs.readFileSync(f, "utf8") }));
}
const STALE_DAYS = 30;
const SEMANTIC_SHOW_TOP = 15; // 오탐 섞인 검토 대기열 — 통합 가능성순 상위만 출력 (curate 1회분 + 여유). 전체는 --full
const TOPIC_SHOW_TOP = 8; // 묶음 하나가 curate 1회분 — 고를 여지만 남긴다. 전체는 --full
const BULK_SHOW_TOP = SEMANTIC_SHOW_TOP; // Stale / JIT Unused 기본 출력 건수 — 검토 대기열과 같은 1회분. 전체는 --full
const PATTERN_MIN_COUNT = 3;
const UNUSED_WARN_DAYS = 30;   // hit=0 + 이 일수 경과 → 미사용 경고
const UNUSED_WARN_MIN_TOTAL = 10;  // totalQueries 가 이 이상일 때만 의미 있는 신호
// 모든 journal 에 공통으로 들어가는 메타 태그 — 패턴 감지에서 제외
// + workers.config.json 의 registered 워커 이름 (도메인-only 태그) 도 제외
function loadNoiseTags() {
  const base = ["playbook-journal", "auto-ingest", "lesson"];
  try {
    const cfg = JSON.parse(fs.readFileSync(WORKERS_CONFIG, "utf-8"));
    return new Set([...base, ...(cfg.registered || []), ...(cfg.special || [])]);
  } catch (err) {
    console.warn(`[lint-content] workers.config.json 읽기 실패 — base tags 만 사용: ${err.message}`);
    return new Set(base);
  }
}
const NOISE_TAGS = loadNoiseTags();

// status enum SSOT = src/lib/schema.ts 의 frontmatterSchema.status (zod).
// lint 는 .mjs 라 TS import 불가 → 소스 regex 파싱으로 동기화 (하드코딩 복제 시 drift 재발).
// 배경: cycle 1630 — "archived" 가 schema 밖 관례로만 존재하며 prod 그래프에 노출되던 drift.
// frontmatter status 는 admin API (safeParse) 경로에서만 검증되고 LLM curate 직접 편집은 무검증.
const SCHEMA_FILE = path.join(process.cwd(), "src", "lib", "schema.ts");
// source 도 같은 구조 (cycle 1833): 사이클이 쓴 글 139편이 source 에 explore-idea·harness-engineering 등
// 카테고리·체인 이름을 적어, 대시보드 Source Mix·Growth 에서 128편이 빠지고 admin 편집이 400 으로 막혔다.
// type 도 같은 구조 (cycle 1925): lint·validate·manifest 셋 다 type 을 안 봐서 `type: blah` 가 전부 통과했다.
function loadSchemaEnums() {
  try {
    const src = fs.readFileSync(SCHEMA_FILE, "utf-8");
    const out = {};
    for (const field of ["status", "source", "type"]) {
      const m = src.match(new RegExp(`\\b${field}:\\s*z\\.enum\\(\\[([^\\]]+)\\]\\)`));
      if (!m) throw new Error(`frontmatterSchema.${field} z.enum 패턴 미발견`);
      out[field] = new Set([...m[1].matchAll(/"([^"]+)"/g)].map((x) => x[1]));
    }
    return out;
  } catch (err) {
    console.warn(`[lint-content] enum 로드 실패 — status/source/type 검사 skip: ${err.message}`);
    return null;
  }
}


function loadEntries() {
  return findMdxFiles(CONTENT_DIR).map((filePath) => {
    const raw = fs.readFileSync(filePath, "utf-8");
    let data, content;
    try {
      ({ data, content } = matter(raw));
    } catch (err) {
      // cycle 1881: 깨진 frontmatter 가 파일 이름 없는 스택으로 lint 전체를 멈췄다
      throw new Error(`${path.relative(process.cwd(), filePath)}: frontmatter YAML 에러 — ${err.reason ?? err.message}`, { cause: err });
    }
    const slug = path
      .relative(CONTENT_DIR, filePath)
      .replace(/\.mdx$/, "")
      .replace(/\\/g, "/");
    // cycle 1933: connections: [42] 같은 값이 checkConnectionPrefix 에서 파일 이름 없는 TypeError 로 lint 를 멈췄다
    // (CI 는 빌드보다 lint --strict 를 먼저 돌려 manifest 생성기의 친절한 오류까지 못 갔다). 오류는 따로 보고하고,
    // 다른 검사에는 문자열 배열로 맞춘 값을 넘긴다.
    return { slug, frontmatter: sanitizeListFields(data), filePath, body: content, listErrors: [...listFieldErrors(data), ...textFieldErrors(data), ...dateFieldErrors(data), ...quizFieldErrors(data), ...confidenceFieldErrors(data), ...seriesFieldErrors(data, slug)] };
  });
}

function checkOrphans(entries) {
  const slugs = new Set(entries.map((e) => e.slug));
  const out = [];
  for (const e of entries) {
    for (const t of e.frontmatter.connections || []) {
      if (!slugs.has(t)) out.push({ from: e.slug, to: t, fromFile: e.filePath });
    }
  }
  return out;
}

// category-rebalance.mjs 제안으로 entry 를 다른 카테고리로 옮긴 뒤, 그 entry 를 가리키던
// 다른 entry들의 connections 가 옛 카테고리 접두사로 남아 orphan 화 되는 패턴 (cycle 1607 분석,
// 291건 전부 이 패턴 — true dangling 0건). basename 이 content/ 전체에서 유일하게 매칭되는
// 경우만 결정론적으로 자동 수정 — 모호하면 손대지 않음.
function escapeRegex(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function fixOrphans(entries, orphans) {
  const basenameToSlugs = new Map();
  for (const e of entries) {
    const base = e.slug.split("/").pop();
    if (!basenameToSlugs.has(base)) basenameToSlugs.set(base, []);
    basenameToSlugs.get(base).push(e.slug);
  }

  const byFile = new Map();
  for (const o of orphans) {
    const base = o.to.split("/").pop();
    const candidates = (basenameToSlugs.get(base) || []).filter((s) => s !== o.to);
    if (candidates.length !== 1) continue; // 모호하거나 true dangling — skip
    if (!byFile.has(o.fromFile)) byFile.set(o.fromFile, []);
    byFile.get(o.fromFile).push({ to: o.to, correctSlug: candidates[0] });
  }

  let filesFixed = 0;
  let replacements = 0;
  const skipped = [];
  for (const [file, fixes] of byFile) {
    const raw = fs.readFileSync(file, "utf-8");
    const fmMatch = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/);
    if (!fmMatch) {
      skipped.push({ file, reason: "no-frontmatter-block" });
      continue;
    }
    const fm = fmMatch[1];
    const fmStart = fmMatch.index + fmMatch[0].indexOf(fm);
    let fmFixed = fm;
    for (const fix of fixes) {
      // inline `[a, b]` 와 block style (`- value`) connections 둘 다 — frontmatter 블록 안에서만 치환
      const pattern = new RegExp(`(^\\s*-\\s*|[\\[,]\\s*)${escapeRegex(fix.to)}(\\s*[,\\]]|\\s*$)`, "gm");
      let count = 0;
      fmFixed = fmFixed.replace(pattern, (match, p1, p2) => {
        count++;
        return `${p1}${fix.correctSlug}${p2}`;
      });
      if (count === 1) replacements++;
      else skipped.push({ file, to: fix.to, reason: count === 0 ? "no-match-in-frontmatter" : `multi-match(${count})` });
    }
    if (fmFixed !== fm) {
      fs.writeFileSync(file, raw.slice(0, fmStart) + fmFixed + raw.slice(fmStart + fm.length), "utf-8");
      filesFixed++;
    }
  }
  return { filesFixed, replacements, skipped };
}

// 활성 entry → archived entry 연결 (cycle 1643). 공개 화면은 archived 를 빼므로 이 연결은 연결 카드에서
// 조용히 사라진다. archive 할 때 inbound 를 옮기지 않으면 누적 → --fix-archived-links 로 재배선.
function fixBodyLinks(entries) {
  const bySlug = new Map(entries.map((e) => [e.slug, e]));
  const broken = findBrokenBodyLinks(entries);
  const bySource = new Map();
  for (const b of broken) if (b.fix) bySource.set(b.slug, [...(bySource.get(b.slug) ?? []), b]);
  let filesFixed = 0, replaced = 0;
  for (const [slug, fixes] of bySource) {
    const file = bySlug.get(slug).filePath;
    const { text, replaced: n } = applyBodyLinkFixes(fs.readFileSync(file, "utf-8"), fixes);
    if (n === 0) continue;
    fs.writeFileSync(file, text, "utf-8");
    filesFixed++;
    replaced += n;
  }
  return { filesFixed, replaced, skipped: broken.filter((b) => !b.fix) };
}

// 본문의 백틱 글 언급(`category/slug`) → 위키 링크 (cycle 1831). frontmatter 는 건드리지 않는다.
function fixSlugMentions(entries) {
  const index = buildMentionIndex(entries);
  let filesFixed = 0, replaced = 0;
  const unresolved = [];
  for (const e of entries) {
    if (e.slug.startsWith("journal/") || isArchived(e)) continue;
    const raw = fs.readFileSync(e.filePath, "utf-8");
    const fm = raw.match(/^---\n[\s\S]*?\n---\n/)?.[0] ?? "";
    const r = linkSlugMentions(raw.slice(fm.length), e.slug, index);
    for (const u of r.unresolved) unresolved.push(`${e.slug}: ${u}`);
    if (r.replaced === 0) continue;
    fs.writeFileSync(e.filePath, fm + r.text, "utf-8");
    filesFixed++;
    replaced += r.replaced;
  }
  return { filesFixed, replaced, unresolved };
}

function fixArchivedLinks(entries) {
  const bySlug = new Map(entries.map((e) => [e.slug, e]));
  const plans = planArchivedLinkRewire(entries);
  let filesFixed = 0, replaced = 0, dropped = 0;
  const skipped = [];
  for (const p of plans) {
    if (p.after.length === 0) { skipped.push({ slug: p.slug, reason: "would-isolate" }); continue; }
    const file = bySlug.get(p.slug).filePath;
    const raw = fs.readFileSync(file, "utf-8");
    const next = replaceConnectionsLine(raw, p.after);
    if (next === null) { skipped.push({ slug: p.slug, reason: "connections-unparseable" }); continue; }
    fs.writeFileSync(file, next, "utf-8");
    filesFixed++;
    replaced += p.replaced.length;
    dropped += p.dropped.length;
  }
  return { filesFixed, replaced, dropped, skipped };
}

function checkIsolated(entries) {
  // journal(append-only 로그) + reports(주간 스냅샷)는 구조적으로 그래프 노드가 아니라
  // 순차 읽기 대상 — connections 없음이 정상. 가짜 isolated 경보 방지 (checkInProgressOldEntries,
  // checkUnusedEntries 와 동일한 journal 제외 관례를 reports 까지 확장)
  return entries
    .filter((e) => !e.frontmatter.connections || e.frontmatter.connections.length === 0)
    .filter((e) => !e.slug.startsWith("journal/") && !e.slug.startsWith("reports/"))
    .map((e) => e.slug);
}

function checkStale(entries) {
  // archived / journal / reports 제외 (cycle 1640 — 78건 구조적 노이즈 제거). 로직: lib/wiki-grave.mjs
  return findStale(entries, { staleDays: STALE_DAYS });
}

function checkPatterns(entries) {
  // journal 시리즈 안에서 메타 태그 제외하고 빈도 카운트
  const tagCount = {};
  const tagToSlug = new Map();
  for (const e of entries) {
    if (e.frontmatter.series === "playbook-journal") {
      for (const tag of e.frontmatter.tags || []) {
        if (NOISE_TAGS.has(tag)) continue;
        tagCount[tag] = (tagCount[tag] || 0) + 1;
      }
    } else {
      for (const tag of e.frontmatter.tags || []) {
        if (!tagToSlug.has(tag)) tagToSlug.set(tag, e.slug);
      }
    }
  }
  return Object.entries(tagCount)
    .filter(([_, n]) => n >= PATTERN_MIN_COUNT)
    .map(([tag, count]) => ({ tag, count, promoted: tagToSlug.get(tag) || null }))
    .sort((a, b) => b.count - a.count);
}

function checkInProgressOldEntries(entries) {
  // status: in-progress 인 채로 오래된 entry — 보강 또는 status 변경 후보
  // journal 제외: append-only 정책으로 status 수정 불가 → 구조적 오경보
  const results = [];
  for (const e of entries) {
    if (e.frontmatter.status !== "in-progress") continue;
    if (e.slug.startsWith("journal/")) continue;
    const days = daysSince(e.frontmatter.date);
    if (days > STALE_DAYS) results.push({ slug: e.slug, days });
  }
  return results;
}

function checkInvalidEnums(entries, enums) {
  // frontmatter status/source/type 가 schema enum 밖 → manifest 는 통과시키지만 admin API 편집 시 safeParse 실패.
  // status 는 prod 필터 (draft/archived 제외) 우회, source 는 대시보드 집계 누락. 미지정은 default 라 정상.
  // journal 제외: append-only 정책 — 5월 Gemini 산출 published/stable/done 13건은 동결 유산.
  if (!enums) return [];
  return entries
    .filter((e) => !e.slug.startsWith("journal/"))
    .flatMap((e) =>
      Object.entries(enums)
        .filter(([field, allowed]) => e.frontmatter[field] !== undefined && !allowed.has(e.frontmatter[field]))
        .map(([field, allowed]) => ({ slug: e.slug, field, value: e.frontmatter[field], allowed })),
    );
}

function checkCategoryDir(entries) {
  // 폴더(content/<dir>/)가 카테고리 이름인데 frontmatter category 가 다르면 목록·사이드바·이전/다음 글이 다른 카테고리에 섞인다.
  // cycle 1840: 주간 리포트 생성기가 category: harness-engineering 을 하드코딩 → reports/week-* 33편이 Harness Engineering 목록에 섞임.
  // journal/ 은 카테고리가 아닌 시리즈 폴더라 제외 (CATEGORIES 에 없음).
  return entries
    .filter((e) => CATEGORIES.includes(e.slug.split("/")[0]))
    .filter((e) => e.frontmatter.category !== e.slug.split("/")[0])
    .map((e) => ({ slug: e.slug, category: e.frontmatter.category, dir: e.slug.split("/")[0] }));
}

function checkKnowledgeInReports(entries) {
  // 생성기(gap-pull·scout) 출력이 reports/(주간 리포트 폴더)에 저장된 글. 이 폴더는 본문 중복 비교·연결 후보·
  // 커버리지에서 모두 빠져, 같은 주제 글이 쌓여도 아무 검사에 안 걸린다 (cycle 1842: 초안 8편, 15편 중 8편은 이미 중복 보관).
  // 처리: 지식 카테고리 폴더로 옮기거나, 기존 글과 겹치면 보관. 경고만 (strict 미포함).
  const GENERATED = new Set(["gap-pull", "scout"]);
  return entries
    .filter((e) => NON_KNOWLEDGE_CATEGORIES.has(e.slug.split("/")[0]) && !isArchived(e))
    .filter((e) => GENERATED.has(e.frontmatter.source))
    .map((e) => ({ slug: e.slug, source: e.frontmatter.source }));
}

function checkMalformedBody(entries) {
  // LLM 생성 본문 구조 결함 — 줄바꿈 소실 (헤딩·코드 펜스가 한 줄에 뭉침) + 중첩 헤딩 (`### ## 트레이드오프`).
  // generate-lesson 생성 루프에서 차단하지만 (cycle 1632), 수동 편집/다른 경로 유입 회귀 가드.
  // journal (append-only) + archived (prod 비노출) 제외.
  return entries
    .filter((e) => !e.slug.startsWith("journal/") && !isArchived(e))
    .flatMap((e) => {
      const out = [];
      const collapsed = detectCollapsedBody(e.body || "");
      if (collapsed) out.push({ slug: e.slug, issue: collapsed });
      const truncated = detectTruncatedBody(e.body || "");
      if (truncated) out.push({ slug: e.slug, issue: truncated });
      // cycle 1925: frontmatter 만 있고 본문이 빈 글은 lint·validate·manifest 를 모두 통과해 빈 페이지로 나갔다.
      if (!(e.body || "").split("\n").some((l) => l.trim() && !/^\s*#{1,6}(\s|$)/.test(l))) out.push({ slug: e.slug, issue: "본문 비어 있음 (헤딩 외 내용 없음)" });
      const { count } = normalizeNestedHeadings(e.body || "");
      if (count > 0) out.push({ slug: e.slug, issue: `중첩 헤딩 ${count}건 (\`### ## X\` / \`**## X**\`)` });
      return out;
    });
}

function checkNearDuplicates(entries) {
  // slug 의미 토큰 Jaccard ≥ NEAR_DUP_THRESHOLD 인 같은 카테고리 쌍 — 통합 (한쪽 archived) 후보.
  // 생성 경로 (gap-pull) 는 cycle 1635 부터 차단, 이 섹션은 기존 누적분 + 다른 경로 유입 가시화.
  // journal (series 번호만 다른 정상 유사 slug) + archived (이미 통합됨) 제외. 경고만 (strict 미포함).
  const slugs = entries
    .filter((e) => !e.slug.startsWith("journal/") && !e.slug.startsWith("reports/") && !isArchived(e))
    .map((e) => e.slug);
  // 본문 비교로 "다른 하위 주제" 판정된 쌍은 제외 (data/near-dup-reviewed.json, cycle 1639)
  return excludeReviewedPairs(findNearDuplicatePairs(slugs), loadReviewedPairs());
}

function loadReviewedPairs() {
  return fs.existsSync(NEAR_DUP_REVIEWED_FILE)
    ? JSON.parse(fs.readFileSync(NEAR_DUP_REVIEWED_FILE, "utf-8")).distinct ?? []
    : [];
}

function checkSemanticDuplicates(entries, nearDups) {
  // 본문 TF-IDF 상호 최근접 — slug 가 달라 Near-Duplicate 에 안 걸리는 의미 중복 (카테고리 무관, cycle 1675).
  // 오탐 섞인 검토 대기열: 본문 비교 후 다른 주제면 data/near-dup-reviewed.json distinct 에 추가.
  // Near-Duplicate 와 같은 쌍은 한 번만 보이도록 뺀다. 경고만 (strict 미포함).
  const active = entries.filter((e) => !e.slug.startsWith("journal/") && !e.slug.startsWith("reports/") && !isArchived(e));
  // reviewed 는 최근접 탐색 안에서 마스킹 (사후 제거 X — 판정 쌍 양쪽의 다음 이웃이 묻히던 결함, cycle 1704)
  const reviewed = loadReviewedPairs();
  const pairs = excludeReviewedPairs(findSemanticDuplicatePairs(active, SEMANTIC_MIN_SCORE, reviewed), nearDups);
  // 둘 다 confidence 1 인 쌍 먼저 — 과거 판정에서 통합 비율이 81% vs 30% (cycle 1711)
  const bySlug = new Map(active.map((e) => [e.slug, e]));
  const ranked = rankByMergeLikelihood(pairs, bySlug).map((p) => ({ ...p, meta: describePair(p, bySlug) }));
  // 같은 주제 쌍을 한자리에 — 쌍 단위로 깎으면 같은 주제가 여러 curate 에 걸쳐 다시 올라온다 (cycle 1713)
  const groups = groupPairsByTopic(ranked, active, SEMANTIC_MIN_SCORE, reviewed);
  // 대기열 쌍 수는 판정해도 안 줄어든다 (다음 이웃이 올라옴) — 진척은 미판정 쌍 전체로 잰다 (cycle 1724)
  // 쌍 점수가 낮아 대기열에 안 뜨는 다편 중복 (15편이 2쌍으로만 보이던 사례, cycle 1761)
  const clusters = findTopicClusters(active, reviewed);
  return { groups, backlog: countSemanticBacklog(active, SEMANTIC_MIN_SCORE, reviewed), clusters };
}

function loadHits() {
  // JIT 검색 hit 맵. totalQueries 가 충분히 쌓였을 때만 (n<10 이면 통계 무의미) → 아니면 null
  let hitsData;
  try {
    hitsData = JSON.parse(fs.readFileSync(HITS_FILE, "utf-8"));
  } catch (err) {
    if (err.code !== "ENOENT") console.warn(`[lint-content] hits.json 파싱 실패 — unused 체크 skip: ${err.message}`);
    return null;
  }
  if ((hitsData.totalQueries || 0) < UNUSED_WARN_MIN_TOTAL) return null;
  return hitsData.hits || {};
}

function checkUnusedEntries(entries, hits) {
  // JIT 검색 hit=0 + UNUSED_WARN_DAYS 경과 → "검색 안 되는" 사각지대 의심. archived/series 제외
  if (!hits) return [];
  return findUnused(entries, hits, { unusedDays: UNUSED_WARN_DAYS });
}

function printSection(title, items, formatItem, footer) {
  if (items.length === 0) return;
  console.log(`=== ${title} ===`);
  for (const item of items) console.log(`  ${formatItem(item)}`);
  if (footer) console.log(`  ${footer}`);
  console.log("");
}

// 대량 정보성 목록 (Stale / JIT Unused) — 카테고리별 건수 + 오래된 순 상위만. 전체는 --full.
// 하드 검사 섹션은 printSection 으로 항상 전체 출력.
function printBulkSection(title, items, formatItem, footer, full) {
  if (items.length === 0) return;
  const view = bulkView(items, { top: BULK_SHOW_TOP, full });
  console.log(`=== ${title} — ${items.length}건 ===`);
  if (view.truncated) {
    console.log(`  카테고리별: ${categoryBreakdown(items).map(([c, n]) => `${c} ${n}`).join(" · ")}`);
    console.log(`  오래된 순 상위 ${view.shown.length}:`);
  }
  for (const item of view.shown) console.log(`  ${formatItem(item)}`);
  if (view.truncated) console.log(`  … 외 ${view.hidden}건 — 전체 목록: pnpm run lint:wiki --full`);
  if (footer) console.log(`  ${footer}`);
  console.log("");
}

function main() {
  const entries = loadEntries();
  // --fix-* 는 정리된 frontmatter 로 connections 줄을 다시 쓴다 — 잘못된 항목이 조용히 사라지지 않게 먼저 멈춘다
  const fixMode = process.argv.some((a) => a.startsWith("--fix-"));
  const listErrorsForFix = entries.filter((e) => e.listErrors.length > 0);
  if (fixMode && listErrorsForFix.length > 0) {
    for (const e of listErrorsForFix) console.error(`❌ ${path.relative(process.cwd(), e.filePath)}: ${e.listErrors.join("; ")}`);
    console.error("목록 필드를 [a, b] 형식으로 먼저 고친 뒤 다시 실행");
    process.exit(1);
  }
  const orphans = checkOrphans(entries);

  if (process.argv.includes("--fix-orphans")) {
    const result = fixOrphans(entries, orphans);
    console.log(`🔧 fix-orphans: ${result.filesFixed}개 파일, ${result.replacements}건 category 접두사 교정`);
    if (result.skipped.length > 0) {
      console.log(`   skip (모호하거나 true dangling): ${result.skipped.length}건`);
      console.log(JSON.stringify(result.skipped, null, 2));
    }
    return;
  }

  if (process.argv.includes("--fix-archived-links")) {
    const r = fixArchivedLinks(entries);
    console.log(`🔧 fix-archived-links: ${r.filesFixed}개 파일, 통합 대상으로 교체 ${r.replaced}건, 제거 ${r.dropped}건`);
    if (r.skipped.length > 0) console.log(`   skip: ${r.skipped.length}건\n${JSON.stringify(r.skipped, null, 2)}`);
    return;
  }

  if (process.argv.includes("--fix-body-links")) {
    const r = fixBodyLinks(entries);
    console.log(`🔧 fix-body-links: ${r.filesFixed}개 파일, ${r.replaced}건 절대 경로로 교체`);
    if (r.skipped.length > 0) console.log(`   skip (대상 글 못 찾음/모호): ${r.skipped.length}건\n${JSON.stringify(r.skipped, null, 2)}`);
    const m = fixSlugMentions(loadEntries());
    console.log(`🔧 fix-body-links: 백틱 글 언급 ${m.replaced}건을 링크로 교체 (${m.filesFixed}개 파일)`);
    if (m.unresolved.length > 0) console.log(`   skip (보관 글, 통합 대상 없음 — 손으로 문장 정리): ${m.unresolved.length}건\n${m.unresolved.join("\n")}`);
    return;
  }

  const connPrefixWarnings = checkConnectionPrefix(entries);
  const badLists = entries.flatMap((e) => e.listErrors.map((error) => ({ slug: e.slug, error })));
  const brokenBodyLinks = findBrokenBodyLinks(entries);
  const brokenDocLinks = findBrokenDocLinks(loadLinkDocs(), entries.map((e) => e.slug));
  const brokenAnchors = findBrokenBodyAnchors(entries);
  const slugMentions = findSlugMentions(entries);
  // strict 는 링크로 바꿀 수 있는데 안 바꾼 언급만. 대상이 없는 언급(보관·삭제 사례 기록 등)은 보고만.
  const slugMentionCount = slugMentions.reduce((n, m) => n + m.count, 0);
  const slugMentionUnresolved = slugMentions.reduce((n, m) => n + m.unresolved.length, 0);
  const selfLinks = findSelfLinks(entries);
  const archivedLinks = findArchivedLinks(entries);
  const brokenChains = findBrokenMergeChains(entries);
  const absorbed = absorbedBy(entries);
  // 통합을 받은 entry 표시 — 보관하려면 통합 표기를 남겨야 연쇄가 유지된다
  const absorbedNote = (slug) => (absorbed.has(slug) ? ` ⚠ 통합 받음 ${absorbed.get(slug).length}건 — 보관 시 "중복 — <slug> 로 통합" 표기 필수` : "");
  const isolated = checkIsolated(entries);
  const stale = checkStale(entries);
  const inProgress = checkInProgressOldEntries(entries);
  const invalidEnum = checkInvalidEnums(entries, loadSchemaEnums());
  const malformedBody = checkMalformedBody(entries);
  const categoryDir = checkCategoryDir(entries);
  const knowledgeInReports = checkKnowledgeInReports(entries);
  const missingRaw = findMissingRawSources(entries);
  const staleRaw = findStaleRawSources(entries);
  const hits = loadHits();
  const unused = checkUnusedEntries(entries, hits);
  const grave = findGraveCandidates(entries, hits, { staleDays: STALE_DAYS, unusedDays: UNUSED_WARN_DAYS });
  const remnants = findTruncatedRemnants(entries);
  const nearDups = checkNearDuplicates(entries);
  const { groups: semanticGroups, backlog: semanticBacklog, clusters: topicClusters } = checkSemanticDuplicates(entries, nearDups);
  const semanticDups = semanticGroups.flat();
  const semanticTopics = semanticGroups.filter((g) => g.length > 1);
  // 묶음은 통째로 보여준다 — 상위 SEMANTIC_SHOW_TOP 쌍을 채우는 묶음까지. 주제 묶음에는 번호를 붙인다.
  let topicNo = 0;
  const full = process.argv.includes("--full");
  const semanticShown = takeWholeGroups(semanticGroups, full ? Infinity : SEMANTIC_SHOW_TOP).flatMap((g) => {
    const label = g.length > 1 ? `[주제 ${++topicNo} · ${g.length}쌍] ` : "";
    return g.map((d) => ({ ...d, label }));
  });
  const patterns = checkPatterns(entries);
  const ctDrift = (scanSolutionCategories(path.join(process.cwd(), "docs", "solutions")) ?? [])
    .flatMap((c) => c.unreflected.map((f) => `${c.name}/${f}`));
  const date = new Date().toISOString().slice(0, 10);

  const sym = (n) => (n === 0 ? "✓" : "⚠");

  console.log(`LINT REPORT — ${date}`);
  console.log("═".repeat(50));
  console.log(`Total entries: ${entries.length}`);
  console.log("");
  console.log(`${sym(badLists.length)} Bad List Field:      ${badLists.length}건 (tags/connections/workers 가 문자열 배열이 아니거나 같은 항목 중복, title/description 이 빈 값·문자열 아님, date/last_verified 가 "YYYY-MM-DD" 아님 — 빌드 실패)`);
  console.log(`${sym(orphans.length)} Orphan Links:        ${orphans.length}건`);
  console.log(`${sym(connPrefixWarnings.length)} Conn Prefix Missing: ${connPrefixWarnings.length}건 (category/ 접두사 없는 connections)`);
  console.log(`${sym(isolated.length)} Isolated Nodes:      ${isolated.length}건`);
  console.log(`${sym(selfLinks.length)} Self Links:          ${selfLinks.length}건 (connections 에 자기 자신 — 화면에선 연결 아님)`);
  console.log(`${sym(archivedLinks.length)} Archived Links:      ${archivedLinks.length}건 (활성 → archived 연결 — 공개 화면에서 사라짐)`);
  console.log(`${sym(brokenChains.length)} Broken Merge Chain:  ${brokenChains.length}건 (통합 표기가 활성 엔트리까지 안 이어짐)`);
  console.log(`${sym(brokenBodyLinks.length)} Broken Body Links:   ${brokenBodyLinks.length}건 (본문 내부 링크가 화면에서 404 — 상대 경로·없는 글, journal 제외)`);
  console.log(`${sym(brokenDocLinks.length)} Broken Doc Links:    ${brokenDocLinks.length}건 (위키 밖 문서 — 커맨드·docs·공유 규칙 — 의 /wiki/ 링크가 404)`);
  console.log(`${sym(slugMentionCount)} Slug Mentions:       ${slugMentionCount}건 (본문이 다른 글을 백틱 코드로 적음 — 눌리지 않음, journal 제외)${slugMentionUnresolved ? ` + 대상 없는 언급 ${slugMentionUnresolved}건 (보고만)` : ""}`);
  console.log(`${sym(stale.length)} Stale:               ${stale.length}건 (confidence<3, ${STALE_DAYS}일+)`);
  console.log(`${sym(inProgress.length)} Long In-Progress:    ${inProgress.length}건 (${STALE_DAYS}일+)`);
  console.log(`${sym(invalidEnum.length)} Invalid Enum:        ${invalidEnum.length}건 (status/source/type 가 schema enum 밖, journal 제외)`);
  console.log(`${sym(categoryDir.length)} Category≠Folder:     ${categoryDir.length}건 (frontmatter category 가 content/<폴더> 와 다름)`);
  console.log(`${sym(knowledgeInReports.length)} Knowledge in Reports: ${knowledgeInReports.length}건 (생성기 글이 주간 리포트 폴더에 — 중복 검사 밖)`);
  console.log(`${sym(malformedBody.length)} Malformed Body:      ${malformedBody.length}건 (빈 본문 / 줄바꿈 소실 / 중첩 헤딩 / 잘림(열린 펜스·빈 끝 소절·문장 중간), journal·archived 제외)`);
  console.log(`${sym(missingRaw.length)} Missing Raw Source:  ${missingRaw.length}건 (raw_source 가 가리키는 원본 파일 없음)`);
  console.log(`${sym(staleRaw.length)} Stale Raw Path:      ${staleRaw.length}건 (원본은 있지만 raw_source 경로가 틀림)`);
  console.log(`${sym(nearDups.length)} Near-Duplicate:      ${nearDups.length}쌍 (slug 의미 토큰 Jaccard ≥ ${NEAR_DUP_THRESHOLD}, 같은 카테고리)`);
  console.log(`${sym(semanticDups.length)} Semantic Dup:        ${semanticDups.length}쌍 (본문 TF-IDF 상호 최근접 ≥ ${SEMANTIC_MIN_SCORE}, 카테고리 무관 — 오탐 포함 검토 대기열, 주제 묶음 ${semanticTopics.length}개에 ${semanticTopics.flat().length}쌍 · 남은 일: 미판정 ${semanticBacklog.pairs}쌍 / 엔트리 ${semanticBacklog.entries}개 — 판정마다 줄어드는 숫자는 이쪽)`);
  console.log(`   Topic Clusters:      ${topicClusters.length}묶음 / ${topicClusters.flatMap((c) => c.slugs).length}편 (비슷한 초안 ${TOPIC_MIN_MEMBERS}편+ 밀집 — 여러 편을 한 편으로 합칠 출발점)`);
  console.log(`${sym(unused.length)} JIT Unused:          ${unused.length}건 (hit=0, ${UNUSED_WARN_DAYS}일+) — search-hits.json 기반`);
  console.log(`${sym(grave.length)} Grave Candidates:    ${grave.length}건 (Stale ∧ JIT Unused ∧ inbound 0 — 바로 archive 가능한 curate 대상)`);
  console.log(`${sym(remnants.length)} Truncated Remnant:   ${remnants.length}건 (생성 글인데 트레이드오프·체크리스트 소절 둘 다 없음 — 잘린 소절을 잘라낸 잔여, confidence 1)`);
  console.log(`${sym(ctDrift.length)} Compiled Truth Drift: ${ctDrift.length}건 (docs/solutions 중 _compiled-truth.md 미반영 — 승격 후 재발은 승격 스캔이 못 봄)`);
  const newPatterns = patterns.filter((p) => !p.promoted);
  console.log(`${newPatterns.length === 0 ? "  " : "💡"} Pattern Candidates:  ${newPatterns.length}건 신규 / ${patterns.length}건 전체 (Journal 태그 ${PATTERN_MIN_COUNT}회+)`);
  console.log("");

  printSection("Bad List Field (문자열 배열이 아니거나 항목이 중복된 목록 필드 · 문자열 아닌 title/description · 형식 틀린 date/last_verified)", badLists, (b) => `${b.slug}: ${b.error}`, "💡 [a, b] 형식으로 — 숫자·빈 항목은 따옴표 문자열로 바꾸거나 지운다");
  printSection("Orphans (참조하지만 엔트리 없음)", orphans, (o) => `${o.from} → ${o.to}`);
  printSection("Conn Prefix Missing (category/ 접두사 없는 connections — orphan 원인)", connPrefixWarnings, (w) => `${w.entry}: connections 에 '${w.connection}' — <category>/${w.connection} 형식 필요`);
  printSection("Isolated (connections 없음)", isolated, (s) => s);
  printSection("Self Links (connections 에 자기 자신)", selfLinks, (s) => `${s.slug}${s.only ? " — 자기 링크뿐이라 실제로는 고립" : ""}`, "💡 connections 에서 자기 slug 를 지우고, 남는 연결이 없으면 관련 엔트리를 찾아 추가");
  printSection("Archived Links (활성 entry 가 archived entry 를 가리킴)", archivedLinks, (l) => `${l.from} → ${l.to}`, "💡 pnpm run lint:wiki --fix-archived-links — 통합 대상으로 교체, 없으면 제거");
  printSection("Broken Merge Chain (archived 의 통합 표기가 활성 엔트리까지 안 이어짐)", brokenChains, (b) => `${b.slug} → ${b.target} (${b.reason})`, "💡 중간에 보관된 엔트리의 description 에 '(중복 — <활성 slug> 로 통합' 표기 추가, 또는 이 archived 의 표기를 활성 대상으로 수정");
  printSection("Broken Body Links (본문 링크를 누르면 404)", brokenBodyLinks, (b) => `${b.slug}: ${b.href} → ${b.resolved}${b.fix ? ` (고칠 경로 ${b.fix})` : " (대상 글 못 찾음)"}`, "💡 pnpm run lint:wiki --fix-body-links — 대상 글을 찾은 링크를 /wiki/<category>/<slug> 절대 경로로 교체");
  printSection("Broken Doc Links (위키 밖 문서의 /wiki/ 링크를 누르면 404)", brokenDocLinks, (b) => `${b.path}: ${b.href}${b.fix ? ` (고칠 경로 ${b.fix})` : " (대상 글 못 찾음 — 링크를 걷고 출처를 글로 남기거나 맞는 글로 교체)"}`, "💡 위키 글이 옮겨졌으면 고칠 경로로, 다른 저장소 기록이면 링크 표기를 걷는다");
  printSection("Broken Anchors (본문 #앵커가 화면 제목 id 와 안 맞아 안 움직임)", brokenAnchors, (a) => `${a.slug}: ${a.href}${a.near ? ` (맞는 앵커 #${a.near})` : ` (${a.target} 에 그런 h2·h3 없음)`}`, "💡 화면 제목 id = h2·h3 글자를 소문자로, 한글·영숫자 외 문자(하이픈·밑줄 포함)는 지우고 공백은 - 로. h1·h4 이하에는 id 가 없다");
  printSection("Slug Mentions (다른 글을 백틱 코드로 적어 링크가 아님)", slugMentions, (m) => `${m.slug}: ${m.count}건${m.unresolved.length ? ` + 보관 글(통합 대상 없음) ${m.unresolved.join(", ")}` : ""}`, "💡 pnpm run lint:wiki --fix-body-links — 가리키는 글(보관 글이면 통합 대상)로 [제목](/wiki/<category>/<slug>) 링크 교체");
  printSection("Grave Candidates (curate 우선 대상 — archive 해도 그래프 안 깨짐)", grave, (g) => `${g.slug} — confidence ${g.confidence}, ${g.days}일 전, hit 0, inbound 0${absorbedNote(g.slug)}`, "💡 본문 훑고 가치 없으면 status: archived. 살릴 가치 있으면 connections 추가 또는 confidence 상향. 판정용 검색은 --no-record (안 붙이면 hit 가 기록돼 후보에서 빠짐)");
  const remnantsShown = full ? remnants : remnants.slice(0, BULK_SHOW_TOP);
  const remnantsHidden = remnants.length - remnantsShown.length;
  printSection(
    `Truncated Remnant (짧은 순 상위 ${remnantsShown.length} / ${remnants.length} — 제목이 약속한 내용이 남아 있는지 본문 확인)`,
    remnantsShown,
    (r) => `${r.slug} — 본문 ${r.chars}자`,
    `${remnantsHidden ? `… 외 ${remnantsHidden}건 — 전체 목록: pnpm run lint:wiki --full\n  ` : ""}💡 짧고 제목이 약속한 내용이 없으면 status: archived (대신할 글이 있으면 description 에 '중복 — <slug> 로 통합') → --fix-archived-links. 길면 두 소절 보강 후 confidence 2`,
  );
  printSection(
    `Semantic Dup (통합 가능성순 상위 ${semanticShown.length} / ${semanticDups.length} — 둘 다 confidence 1 먼저, 그 안은 점수순. 같은 주제 쌍은 앞선 쌍 뒤로 모음)`,
    semanticShown,
    (d) => `${d.label}${d.a} ≈ ${d.b} (${d.score.toFixed(2)} · ${d.meta})${[d.a, d.b].filter((x) => absorbed.has(x)).map((x) => ` ⚠ ${x.split("/")[1]} 통합 받음 ${absorbed.get(x).length}건`).join("")}`,
    "💡 본문 비교 → 같은 주제면 한쪽 통합 후 archived, 다른 주제면 data/near-dup-reviewed.json distinct 에 추가 (다시 안 뜸). [주제 N] 은 한 번에 판정 — 엔트리 여럿을 하나로 모을 수 있는지 먼저 본다. ⚠ 통합 받음 = 그쪽을 보관하려면 통합 표기를 남겨야 연쇄 유지",
  );
  const clustersShown = full ? topicClusters : topicClusters.slice(0, TOPIC_SHOW_TOP);
  printSection(
    `Topic Clusters (밀집한 순 상위 ${clustersShown.length} / ${topicClusters.length}묶음)`,
    clustersShown,
    (c) => `[${c.slugs.length}편 · ${c.score.toFixed(2)}] ${c.slugs.join(" · ")}`,
    "💡 한 묶음을 골라 본문을 읽고 같은 글이면 한 편으로 통합. 묶음은 출발점일 뿐 — 빠진 글은 connections·제목으로 더 찾고, 다른 주제인 글은 남긴다",
  );
  printSection("Compiled Truth Drift (docs/solutions 미반영)", ctDrift, (f) => f, "💡 _compiled-truth.md 표에 행 추가 + 기존 게이트가 이 재발을 막는지 판단 (못 막으면 게이트 보강)");
  printBulkSection("Stale (보강 또는 아카이브)", stale, (s) => `${s.slug} — confidence ${s.confidence}, ${s.days}일 전`, null, full);
  printSection("Long In-Progress (status 변경 또는 보강)", inProgress, (s) => `${s.slug} — ${s.days}일 전 작성, 여전히 in-progress`);
  printSection("Category ≠ Folder (frontmatter category 가 폴더와 다름 — 다른 카테고리 목록에 섞임)", categoryDir, (c) => `${c.slug} — category: ${c.category} (폴더: ${c.dir})`);
  printSection("Knowledge in Reports (생성기 글이 reports/ 에 — 지식 카테고리로 이동 또는 보관)", knowledgeInReports, (k) => `${k.slug} — source: ${k.source}`);
  printSection("Invalid Enum (status/source/type 가 schema enum 밖)", invalidEnum, (s) => `${s.slug} — ${s.field}: ${s.value} (허용: ${[...s.allowed].join("/")})`);
  printSection("Malformed Body (LLM 본문 구조 결함)", malformedBody, (m) => `${m.slug} — ${m.issue}`);
  printSection("Missing Raw Source (원본 파일 없음)", missingRaw, (m) => `${m.slug} → ${m.raw}`, "💡 글만 옮기고 원본을 빠뜨린 경우 — 원래 PR 브랜치 (refs/pull/<번호>/head) 나 git history 에서 raw-sources/ 파일을 복구");
  printSection("Stale Raw Path (경로 틀림)", staleRaw, (m) => `${m.slug}: ${m.raw} → ${m.actual}`, "💡 node scripts/raw-archive.mjs 가 실제 위치로 고친다");
  printSection("Near-Duplicate (통합 후보 — 한쪽 status: archived)", nearDups, (d) => `${d.a} ≈ ${d.b} (${d.score.toFixed(2)})`);
  printBulkSection("JIT Unused (검색 hit 0, 사각지대 의심)", unused, (s) => `${s.slug} — ${s.days}일 전 작성, JIT 검색 한 번도 안 걸림`, "💡 실 활용 없으면 wiki 에서 archive 또는 connections 재검토 권장", full);
  printSection("Pattern Promotion Candidates", patterns, (p) =>
    p.promoted
      ? `✓ '${p.tag}' (Journal ${p.count}건) — 이미 승격: ${p.promoted}`
      : `💡 '${p.tag}' (Journal ${p.count}건) — Wiki 엔트리화 검토`,
  );

  console.log("───");
  console.log("의미 판단 (제목 유사도 / 중복 / 패턴→entry 결정) 은 Claude 가 /lint 호출 시 추가 분석.");
  console.log(`Frontmatter 검증 + INDEX 동기화 + Workers 이름 검증은 generate-content-manifest.mjs 에서 처리.`);

  // --strict 모드 — orphan/isolated > 0 이면 exit 1 (회귀 가드)
  // ci.yml 이 PR 과 main push 마다 실행 → LLM 이 만든 잘못된 connections·깨진 본문 차단
  const strict = process.argv.includes("--strict");
  if (strict && (badLists.length > 0 || orphans.length > 0 || isolated.length > 0 || selfLinks.length > 0 || archivedLinks.length > 0 || brokenChains.length > 0 || brokenBodyLinks.length > 0 || brokenDocLinks.length > 0 || brokenAnchors.length > 0 || slugMentionCount > 0 || connPrefixWarnings.length > 0 || invalidEnum.length > 0 || categoryDir.length > 0 || malformedBody.length > 0 || missingRaw.length > 0 || staleRaw.length > 0)) {
    console.error("");
    console.error(`❌ STRICT MODE FAIL — bad-list-field=${badLists.length}, orphans=${orphans.length}, conn-prefix-missing=${connPrefixWarnings.length}, isolated=${isolated.length}, self-links=${selfLinks.length}, archived-links=${archivedLinks.length}, broken-merge-chain=${brokenChains.length}, broken-body-links=${brokenBodyLinks.length}, broken-doc-links=${brokenDocLinks.length}, broken-anchors=${brokenAnchors.length}, slug-mentions=${slugMentionCount}, invalid-enum=${invalidEnum.length}, category-dir=${categoryDir.length}, malformed-body=${malformedBody.length}, missing-raw=${missingRaw.length}, stale-raw-path=${staleRaw.length}`);
    console.error("   회귀 가드: connections 변경 후 재검증 필요. orphan/isolated/conn-prefix 0 이어야 통과.");
    process.exit(1);
  }
}

main();
