import fs from "fs";
import path from "path";
import { CATEGORIES, CATEGORY_LABELS } from "./lib/categories.mjs";
import { loadMdxEntries } from "./lib/fs-helpers.mjs";

const CONTENT_DIR = path.join(process.cwd(), "content");
const OUTPUT_FILE = path.join(
  process.cwd(),
  "src",
  "generated",
  "content-manifest.json"
);

const REQUIRED_FIELDS = ["title", "category", "date", "tags", "description"];
const MS_PER_DAY = 1000 * 60 * 60 * 24;
const EMPTY_NODE_PREFIX = "__empty__";

function writeJsonFile(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2));
}

function avgConfidence(items) {
  if (items.length === 0) return 0;
  return +(items.reduce((s, e) => s + e.frontmatter.confidence, 0) / items.length).toFixed(1);
}

// workers frontmatter 검증 기준 — 레포 진실 소스 (workers.config.json) 우선.
// 머신 로컬 (~/.config/claude-hub/projects.conf) 은 fallback (개발자 편의).
// 레포 파일 사용 시 contributor / 다른 머신 / CI 모두 동일 검증 동작 (reproducibility).
const REPO_WORKERS_CONFIG = path.join(process.cwd(), "workers.config.json");
const PROJECTS_CONF_PATH =
  process.env.HUB_PROJECTS_CONF ||
  path.join(process.env.HOME || "", ".config", "claude-hub", "projects.conf");

function loadRegisteredWorkers() {
  // 1순위: 레포 파일
  if (fs.existsSync(REPO_WORKERS_CONFIG)) {
    try {
      const cfg = JSON.parse(fs.readFileSync(REPO_WORKERS_CONFIG, "utf-8"));
      const names = new Set(cfg.registered || []);
      return { names, source: REPO_WORKERS_CONFIG };
    } catch (e) {
      console.warn(`⚠️ ${REPO_WORKERS_CONFIG} 파싱 실패: ${e.message}`);
    }
  }
  // 2순위 (fallback): 머신 로컬 projects.conf
  if (fs.existsSync(PROJECTS_CONF_PATH)) {
    const lines = fs.readFileSync(PROJECTS_CONF_PATH, "utf-8").split("\n");
    const names = new Set();
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const [name] = trimmed.split(":");
      if (name) names.add(name.trim());
    }
    return { names, source: PROJECTS_CONF_PATH };
  }
  return null;
}

const { names: REGISTERED_WORKERS = null, source: REGISTERED_SOURCE = null } =
  loadRegisteredWorkers() ?? {};


function validateFrontmatter(data, filePath) {
  const errors = [];

  for (const field of REQUIRED_FIELDS) {
    if (data[field] === undefined || data[field] === null) {
      errors.push(`Missing required field: ${field}`);
    }
  }

  // 따옴표 없는 date: 2026-12-24 는 YAML 이 Date 객체로 읽어, 아래 정렬의 localeCompare 에서
  // 파일 이름 없이 전체가 죽는다 (validate-content 는 통과 → prebuild 에서만 실패, cycle 1883).
  if (data.date !== undefined && data.date !== null &&
      (typeof data.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(data.date))) {
    const shown = data.date instanceof Date ? data.date.toISOString().slice(0, 10) : String(data.date);
    errors.push(`date must be a quoted "YYYY-MM-DD" string, got: ${shown} (${data.date instanceof Date ? "unquoted → YAML Date" : typeof data.date})`);
  }

  // 목록 필드는 문자열 배열이어야 한다 (src/lib/schema.ts 의 z.array(z.string()) 과 같은 기준).
  // 문자열 한 줄을 적으면 connections 는 글자마다 그래프 노드가 생기고(c, o, n, ...),
  // tags 문자열은 summary-card 의 tags.map 에서 화면이 죽는다 (cycle 1885).
  for (const field of ["tags", "connections", "workers"]) {
    const v = data[field];
    if (v === undefined || v === null) continue;
    if (!Array.isArray(v) || v.some((x) => typeof x !== "string")) {
      const shown = Array.isArray(v) ? JSON.stringify(v) : `${typeof v} ${JSON.stringify(v)}`;
      errors.push(`${field} must be a list of strings like [a, b], got: ${shown}`);
    }
  }

  if (data.category && !CATEGORIES.includes(data.category)) {
    errors.push(
      `Invalid category "${data.category}". Must be one of: ${CATEGORIES.join(", ")}`
    );
  }

  if (
    data.confidence !== undefined &&
    (typeof data.confidence !== "number" || data.confidence < 1 || data.confidence > 5)
  ) {
    errors.push(`Confidence must be a number between 1 and 5, got: ${data.confidence}`);
  }

  // workers 필드 검증: 등록 이름 또는 "all" 만 허용 (오타 방어).
  // REGISTERED_SOURCE 가 레포 파일이면 hard fail, 머신 로컬 fallback 이면도 동일 처리 (의도적 등록 가정).
  // 둘 다 없으면 검증 skip (graceful — 첫 clone 부트스트랩 시 등).
  if (REGISTERED_WORKERS && Array.isArray(data.workers) && data.workers.length > 0) {
    const valid = new Set(["all", ...REGISTERED_WORKERS]);
    for (const w of data.workers) {
      if (!valid.has(w)) {
        errors.push(
          `Invalid worker name "${w}". Must be "all" or one of: ${[...REGISTERED_WORKERS].sort().join(", ")} (registered in ${REGISTERED_SOURCE})`
        );
      }
    }
  }

  if (errors.length > 0) {
    console.error(`\n❌ Validation errors in ${filePath}:`);
    errors.forEach((e) => console.error(`   - ${e}`));
    return false;
  }
  return true;
}

function main() {
  console.log("📦 Generating content manifest...");

  const rawEntries = loadMdxEntries(CONTENT_DIR);

  if (rawEntries.length === 0) {
    console.log("   No MDX files found. Writing empty manifest.");
    const emptyManifest = { entries: [], graph: { nodes: [], edges: [] } };
    writeJsonFile(OUTPUT_FILE, emptyManifest);
    return;
  }

  const entries = [];
  let hasErrors = false;

  for (const { slug, frontmatter: data, path: filePath } of rawEntries) {
    const relativePath = path.relative(CONTENT_DIR, filePath);

    if (!validateFrontmatter(data, relativePath)) {
      hasErrors = true;
      continue;
    }

    data.confidence = data.confidence || 1;
    data.connections = data.connections || [];
    data.status = data.status || "draft";
    data.type = data.type || "entry";
    data.tags = data.tags || [];

    entries.push({ slug, frontmatter: data });
  }

  if (hasErrors) {
    process.exit(1);
  }

  // Build graph
  const allSlugs = new Set(entries.map((e) => e.slug));
  // 상태로 거르지 않는다 — 공개 여부(archived 제외)는 src/lib/content.ts getManifest() 한 곳에서 정한다.
  // 예전엔 NODE_ENV=production 일 때만 draft·archived 를 빼서, 빌드 환경에 따라 목록에 보이는 초안 519편이
  // 그래프에서만 사라졌다 (cycle 1839).
  const nodes = entries
    .map((e) => ({
      id: e.slug,
      label: e.frontmatter.title,
      category: e.frontmatter.category,
      confidence: e.frontmatter.confidence,
      description: e.frontmatter.description,
    }));

  const nodeIds = new Set(nodes.map((n) => n.id));
  const edges = [];
  const danglingConnections = [];
  // 그래프는 화살표 없는 직선 — A→B 와 B→A 를 둘 다 넣으면 같은 선을 두 번 그리고 인력도 두 배 (cycle 1838: 7546 중 2013)
  const edgeKeys = new Set();

  for (const entry of entries) {
    for (const target of entry.frontmatter.connections) {
      if (nodeIds.has(target)) {
        const key = [entry.slug, target].sort().join("\u0000");
        if (edgeKeys.has(key)) continue;
        edgeKeys.add(key);
        edges.push({ source: entry.slug, target });
      } else if (!allSlugs.has(target)) {
        danglingConnections.push({ from: entry.slug, to: target });
      }
    }
  }

  if (danglingConnections.length > 0) {
    console.warn("\n⚠️  Dangling connections (referenced but not found):");
    danglingConnections.forEach((d) =>
      console.warn(`   ${d.from} → ${d.to}`)
    );
    // Add gray placeholder nodes for dangling connections
    const danglingByTarget = new Map();
    for (const d of danglingConnections) {
      if (!danglingByTarget.has(d.to)) danglingByTarget.set(d.to, []);
      danglingByTarget.get(d.to).push(d);
    }
    for (const [target, dangling] of danglingByTarget) {
      nodes.push({
        id: target,
        label: target.split("/").pop().replace(/-/g, " "),
        category: "infrastructure",
        confidence: 0,
        description: "아직 작성되지 않은 엔트리",
      });
      for (const d of dangling) {
        edges.push({ source: d.from, target });
      }
    }
  }

  // Build byCategory Map once — reused for empty-category placeholders and categoryStats
  const byCategory = new Map();
  for (const e of entries) {
    const cat = e.frontmatter.category;
    if (!byCategory.has(cat)) byCategory.set(cat, []);
    byCategory.get(cat).push(e);
  }

  // Add placeholder nodes for empty categories (shown as grey in graph)
  for (const cat of CATEGORIES) {
    if (!byCategory.has(cat)) {
      const nodeId = `${EMPTY_NODE_PREFIX}${cat}`;
      nodes.push({
        id: nodeId,
        label: CATEGORY_LABELS[cat] || cat,
        category: cat,
        confidence: 0,
        description: "Coming Soon",
      });
    }
  }

  // Calculate streak — sorted ascending; .at(-1) = most recent
  const dateSet = new Set(entries.map((e) => e.frontmatter.date));
  const dates = [...dateSet].sort();
  let currentStreak = 0;
  let longestStreak = 0;

  if (dates.length > 0) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    let checkDate = new Date(today);
    const todayStr = checkDate.toISOString().split("T")[0];
    if (!dateSet.has(todayStr)) {
      checkDate = new Date(dates.at(-1));
      checkDate.setHours(0, 0, 0, 0);
    }

    while (dateSet.has(checkDate.toISOString().split("T")[0])) {
      currentStreak++;
      checkDate.setDate(checkDate.getDate() - 1);
    }

    let streak = 1;
    for (let i = 1; i < dates.length; i++) {
      const prev = new Date(dates[i - 1]);
      const curr = new Date(dates[i]);
      const diffDays = Math.round((curr - prev) / MS_PER_DAY);
      if (diffDays === 1) {
        streak++;
      } else if (diffDays > 1) {
        longestStreak = Math.max(longestStreak, streak);
        streak = 1;
      }
    }
    longestStreak = Math.max(longestStreak, streak);
  }

  const dailyEntries = {};
  for (const entry of entries) {
    const d = entry.frontmatter.date;
    dailyEntries[d] = (dailyEntries[d] || 0) + 1;
  }

  const categoryStats = {};
  for (const cat of CATEGORIES) {
    const catEntries = byCategory.get(cat) || [];
    categoryStats[cat] = {
      count: catEntries.length,
      avgConfidence: avgConfidence(catEntries),
      complete: catEntries.filter((e) => e.frontmatter.status === "complete").length,
    };
  }

  // Weekly stats (last 4 weeks)
  const weeklyStats = [];
  const now = new Date();
  for (let w = 0; w < 4; w++) {
    const weekEnd = new Date(now);
    weekEnd.setDate(weekEnd.getDate() - w * 7);
    const weekStart = new Date(weekEnd);
    weekStart.setDate(weekStart.getDate() - 7);
    const startStr = weekStart.toISOString().split("T")[0];
    const endStr = weekEnd.toISOString().split("T")[0];
    const weekEntries = entries.filter((e) => e.frontmatter.date >= startStr && e.frontmatter.date <= endStr);
    weeklyStats.push({
      week: w === 0 ? "이번 주" : `${w}주 전`,
      count: weekEntries.length,
      startDate: startStr,
      endDate: endStr,
    });
  }

  const recentEntries = [...entries]
    .sort((a, b) => b.frontmatter.date.localeCompare(a.frontmatter.date))
    .slice(0, 5)
    .map((e) => ({ slug: e.slug, title: e.frontmatter.title, date: e.frontmatter.date, category: e.frontmatter.category }));

  const manifest = {
    entries: entries.map((e) => ({ slug: e.slug, frontmatter: e.frontmatter })),
    graph: { nodes, edges },
    streak: {
      current: currentStreak,
      longest: longestStreak,
      lastActiveDate: dates.at(-1) || null,
    },
    dailyEntries,
    stats: {
      totalEntries: entries.length,
      totalComplete: Object.values(categoryStats).reduce((s, c) => s + c.complete, 0),
      avgConfidence: avgConfidence(entries),
      categoryStats,
      weeklyStats,
      recentEntries,
    },
  };

  writeJsonFile(OUTPUT_FILE, manifest);

  console.log(
    `✅ Manifest generated: ${entries.length} entries, ${nodes.length} nodes, ${edges.length} edges`
  );

  // ── Generate INDEX.md ──
  generateIndex(entries, edges, byCategory);
}

function generateIndex(entries, edges, byCategory) {
  const INDEX_FILE = path.join(process.cwd(), "INDEX.md");

  // 생성 시각을 적으면 글이 그대로여도 실행마다 이 줄이 바뀐다. 그래서 build·dev·vitest 뒤
  // "INDEX.md 되돌리기" 관례가 생겼고, 그 되돌리기가 진짜 변경분까지 지워 낡은 INDEX 가 커밋됐다
  // (cycle 1884 보관 6건 누락). 글에서만 값을 뽑아, 같은 글이면 같은 INDEX 가 나오게 한다 (cycle 1886).
  const latest = entries.reduce((m, e) => (e.frontmatter.date > m ? e.frontmatter.date : m), "");
  const lines = [];

  lines.push(`# Playbook Wiki Index`);
  lines.push(`Latest entry date: ${latest || "(없음)"}`);
  lines.push("");

  // ── Entries by category ──
  lines.push(`## 엔트리 (${entries.length}개)`);
  lines.push("");

  for (const cat of CATEGORIES) {
    const catEntries = byCategory.get(cat);
    if (!catEntries || catEntries.length === 0) continue;
    const label = CATEGORY_LABELS[cat] || cat;
    lines.push(`### ${label}`);
    for (const e of catEntries) {
      const conf = e.frontmatter.confidence || 1;
      const status = e.frontmatter.status || "draft";
      lines.push(`- [${e.frontmatter.title}](wiki/${e.slug}) — confidence: ${conf}, status: ${status}`);
    }
    lines.push("");
  }

  // ── Cross-references ──
  lines.push(`## 교차 참조 (connections 기반)`);
  const seen = new Set();
  for (const edge of edges) {
    // Skip roadmap/placeholder edges
    if (edge.source.startsWith("roadmap/") || edge.target.startsWith("roadmap/")) continue;
    if (edge.source.startsWith(EMPTY_NODE_PREFIX) || edge.target.startsWith(EMPTY_NODE_PREFIX)) continue;
    const key = [edge.source, edge.target].sort().join(" <-> ");
    if (seen.has(key)) continue;
    seen.add(key);
    lines.push(`- ${edge.source} ↔ ${edge.target}`);
  }
  if (seen.size === 0) {
    lines.push("- (아직 교차 참조 없음)");
  }
  lines.push("");

  fs.writeFileSync(INDEX_FILE, lines.join("\n"));
  console.log(`📋 INDEX.md generated: ${entries.length} entries indexed`);
}

main();
