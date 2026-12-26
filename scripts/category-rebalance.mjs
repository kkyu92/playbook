#!/usr/bin/env node
/**
 * Category Rebalance Scanner — self-gating
 *
 * 목적: 카테고리 분포 쏠림 / coherence / outlier / 선언-현실 드리프트를 탐지.
 * 실행 시점 N 에 따라 silent-skip. 오늘 N=17 이면 조용히 종료, 3개월 뒤 N=80 이면 활성화.
 *
 * 사용:
 *   node scripts/category-rebalance.mjs              — markdown 리포트
 *   node scripts/category-rebalance.mjs --json       — JSON (CI 연동)
 *   node scripts/category-rebalance.mjs --verbose    — skip 이유까지 출력
 *   node scripts/category-rebalance.mjs --date 2026-12-27 — 제목에 날짜 (월간 이슈 본문용)
 *
 * Gate:
 *   N_total < GATE_TOTAL (30)  → silent exit, JSON { skip: true }
 *   N_cluster < GATE_CLUSTER (10) → 그 카테고리 coherence/outlier 분석만 skip (count 는 항상 보고)
 *
 * 입력: public/embeddings.json (source_type: 'entry' 만 사용)
 * 참조: memory/feedback_snapshot_as_constraint_fallacy.md
 */

import fs from "fs";
import path from "path";
import matter from "gray-matter";
import { CATEGORIES } from "./lib/categories.mjs";
import { centerVectors, computeImbalance, cosine, findOutliers, meanVector } from "./lib/category-stats.mjs";
import { isArchivedStatus } from "./lib/entry-status.mjs";
import { findFilesByExt } from "./lib/fs-helpers.mjs";

const ROOT = process.cwd();
const EMBEDDINGS_PATH = path.join(ROOT, "public", "embeddings.json");
const CONTENT_DIR = path.join(ROOT, "content");

const args = process.argv.slice(2);
const jsonMode = args.includes("--json");
const verbose = args.includes("--verbose");

function argVal(name, fallback) {
  const i = args.indexOf(name);
  if (i === -1) return fallback;
  const v = parseFloat(args[i + 1]);
  return Number.isFinite(v) ? v : fallback;
}

const GATE_TOTAL = argVal("--gate-total", 30);
const GATE_CLUSTER = argVal("--gate-cluster", 10);
const OUTLIER_MARGIN = argVal("--outlier-margin", 0);
// 이슈 본문은 65,536자까지만 새로 만들 수 있다 (2026-11·12월 실행이 이 한도로 실패).
// 한 달에 한 번 사람이 훑을 분량만 싣고, 전체 건수는 따로 적는다.
const OUTLIER_LIMIT = argVal("--outlier-limit", 20);
const IMBALANCE_RATIO = argVal("--imbalance-ratio", 3.0);
// 이슈 본문 제목에 붙일 날짜. 워크플로가 제목·N_total 을 따로 한 번 더 적어 본문에 두 번씩 나왔다 (cycle 1938).
const dateIdx = args.indexOf("--date");
const REPORT_DATE = dateIdx !== -1 && args[dateIdx + 1] && !args[dateIdx + 1].startsWith("--") ? args[dateIdx + 1] : null;

function loadEntryVectors() {
  if (!fs.existsSync(EMBEDDINGS_PATH)) {
    throw new Error(`embeddings.json 없음 — pnpm embed-content 먼저 실행 (${EMBEDDINGS_PATH})`);
  }
  const data = JSON.parse(fs.readFileSync(EMBEDDINGS_PATH, "utf8"));
  const entries = new Map();
  for (const ch of data.chunks) {
    if (ch.source !== "entry") continue;
    if (ch.category === "journal") continue;
    if (!entries.has(ch.slug)) {
      entries.set(ch.slug, { slug: ch.slug, category: ch.category, title: ch.title, vectors: [] });
    }
    entries.get(ch.slug).vectors.push(ch.vector);
  }
  const list = Array.from(entries.values());
  for (const e of list) {
    e.vector = meanVector(e.vectors);
    delete e.vectors;
  }
  // 공통 성분을 빼야 아래 모든 유사도가 카테고리 차이를 드러낸다 (lib/category-stats.mjs centerVectors).
  const { vectors, sharedNorm } = centerVectors(list.map((e) => e.vector));
  list.forEach((e, i) => { e.vector = vectors[i]; });
  return { entries: list, sharedNorm };
}

function detectSchemaDrift() {
  const declared = new Set(CATEGORIES);
  const onDisk = new Set();
  if (fs.existsSync(CONTENT_DIR)) {
    for (const d of fs.readdirSync(CONTENT_DIR, { withFileTypes: true })) {
      if (d.isDirectory()) onDisk.add(d.name);
    }
  }
  const declaredButMissing = [...declared].filter((c) => !onDisk.has(c));
  const presentButUndeclared = [...onDisk].filter((c) => !declared.has(c) && c !== "journal");
  return { declaredButMissing, presentButUndeclared, journalSeparate: onDisk.has("journal") };
}

// 임베딩 대상과 같은 기준 — 보관(archived) 글은 색인에서 빠지므로 세지 않는다.
function countContentEntries() {
  return findFilesByExt(CONTENT_DIR, ".mdx").filter((file) => {
    if (path.relative(CONTENT_DIR, file).split(path.sep)[0] === "journal") return false;
    return !isArchivedStatus(matter(fs.readFileSync(file, "utf8")).data.status);
  }).length;
}

function analyze() {
  const { entries, sharedNorm } = loadEntryVectors();
  const drift = detectSchemaDrift();
  const N_content = countContentEntries();

  const byCategory = new Map();
  for (const e of entries) {
    if (!byCategory.has(e.category)) byCategory.set(e.category, []);
    byCategory.get(e.category).push(e);
  }

  const N_total = entries.length;
  const embeddingsStaleness = N_content > 0 && (N_content - N_total) / N_content > 0.1
    ? `⚠️ embeddings 스탈 감지: N_embedded=${N_total}, N_content=${N_content} (${Math.round((N_content - N_total) / N_content * 100)}% 미임베드 — pnpm embed-content 권장)`
    : null;

  const categoryReports = [];
  for (const cat of CATEGORIES) {
    const members = byCategory.get(cat) ?? [];
    categoryReports.push({
      category: cat,
      count: members.length,
      analyzed: false,
      coherence: null,
      nearestOther: null,
      nearestOtherSim: null,
      outlierCount: 0,
    });
  }

  if (N_total < GATE_TOTAL) {
    return {
      skipped: true,
      reason: `N_total=${N_total} < GATE_TOTAL=${GATE_TOTAL}`,
      n_total: N_total,
      n_by_category: Object.fromEntries(categoryReports.map((r) => [r.category, r.count])),
      drift,
    };
  }

  const catMeanVec = new Map();
  for (const [cat, members] of byCategory) {
    if (members.length === 0) continue;
    catMeanVec.set(cat, meanVector(members.map((m) => m.vector)));
  }

  for (const report of categoryReports) {
    const members = byCategory.get(report.category) ?? [];
    if (members.length < GATE_CLUSTER) continue;

    let coh = 0;
    let pairs = 0;
    for (let i = 0; i < members.length; i++) {
      for (let j = i + 1; j < members.length; j++) {
        coh += cosine(members[i].vector, members[j].vector);
        pairs++;
      }
    }
    report.coherence = pairs > 0 ? coh / pairs : null;

    let bestOther = null;
    let bestSim = -1;
    const ownMean = catMeanVec.get(report.category);
    for (const [other, otherMean] of catMeanVec) {
      if (other === report.category) continue;
      const sim = cosine(ownMean, otherMean);
      if (sim > bestSim) {
        bestSim = sim;
        bestOther = other;
      }
    }
    report.nearestOther = bestOther;
    report.nearestOtherSim = bestSim;
    report.analyzed = true;
  }

  const outliers = findOutliers(byCategory, { minCluster: GATE_CLUSTER, margin: OUTLIER_MARGIN });
  for (const o of outliers) {
    const report = categoryReports.find((r) => r.category === o.current);
    if (report) report.outlierCount++;
  }

  return {
    skipped: false,
    n_total: N_total,
    n_content: N_content,
    sharedNorm,
    embeddingsStaleness,
    categories: categoryReports,
    outliers: outliers.slice(0, OUTLIER_LIMIT),
    outlierTotal: outliers.length,
    imbalance: computeImbalance(categoryReports.map((r) => r.count), IMBALANCE_RATIO),
    drift,
  };
}

function toMarkdown(r) {
  if (r.skipped) {
    return `## 🗂️ Category Rebalance — SKIP\n\n${r.reason}\n\nN_total=${r.n_total}. 카테고리별: ${Object.entries(
      r.n_by_category,
    )
      .map(([k, v]) => `${k}:${v}`)
      .join(", ")}`;
  }

  const out = [];
  out.push(`## 🗂️ Category Rebalance Report${REPORT_DATE ? ` (${REPORT_DATE})` : ""}`);
  out.push("");
  out.push(`**N_total** = ${r.n_total} entries (journal·보관 글 제외)`);
  if (r.embeddingsStaleness) { out.push(""); out.push(r.embeddingsStaleness); }
  if (r.imbalance.ratio !== null) {
    out.push(`**Imbalance ratio** = ${r.imbalance.ratio.toFixed(2)} (max=${r.imbalance.max}, min=${r.imbalance.min})${r.imbalance.flagged ? " ⚠️" : ""}`);
  }
  out.push("");
  out.push("### 카테고리별 지표");
  out.push("");
  out.push(`모든 글이 공유하는 성분(크기 ${r.sharedNorm.toFixed(3)})을 뺀 뒤 잰 값이다. 응집도는 높을수록 글끼리 주제가 모여 있고, 0 근처면 주제가 흩어진 카테고리다. 이탈 비율이 높은 카테고리는 다른 카테고리와 경계가 겹치거나 여러 주제를 받아 주는 카테고리다.`);
  out.push("");
  out.push("| 카테고리 | count | coherence | nearest-other | sim | 이탈 비율 |");
  out.push("|---|---|---|---|---|---|");
  for (const c of r.categories) {
    const coh = c.coherence !== null ? c.coherence.toFixed(3) : "—";
    const near = c.nearestOther ?? "—";
    const sim = c.nearestOtherSim !== null ? c.nearestOtherSim.toFixed(3) : "—";
    const gated = !c.analyzed && c.count > 0 ? ` (< GATE_CLUSTER=${GATE_CLUSTER})` : "";
    const rate = c.analyzed ? `${c.outlierCount}/${c.count} (${Math.round((100 * c.outlierCount) / c.count)}%)` : "—";
    out.push(`| ${c.category} | ${c.count}${gated} | ${coh} | ${near} | ${sim} | ${rate} |`);
  }
  out.push("");

  if (r.outliers.length > 0) {
    out.push(`### 다른 카테고리에 더 가까운 글 — 상위 ${r.outliers.length} / 전체 ${r.outlierTotal}`);
    out.push("");
    out.push("두 유사도의 차이가 작으면 카테고리끼리 주제가 겹친다는 뜻이지 오분류가 아니다.");
    out.push("");
    out.push("| entry | 현재 | 제안 | ownSim | suggestedSim | Δ |");
    out.push("|---|---|---|---|---|---|");
    for (const o of r.outliers) {
      out.push(`| \`${o.slug}\` | ${o.current} | **${o.suggested}** | ${o.ownSim} | ${o.suggestedSim} | +${o.delta} |`);
    }
    out.push("");
  }

  const drift = r.drift;
  const driftLines = [];
  if (drift.declaredButMissing.length > 0) {
    driftLines.push(`- **선언됐지만 디렉터리 없음**: ${drift.declaredButMissing.join(", ")}`);
  }
  if (drift.presentButUndeclared.length > 0) {
    driftLines.push(`- **디렉터리 있지만 선언 안 됨**: ${drift.presentButUndeclared.join(", ")}`);
  }
  if (driftLines.length > 0) {
    out.push("### 선언-현실 드리프트");
    out.push("");
    out.push(...driftLines);
    out.push("");
  }

  return out.join("\n");
}

function main() {
  const r = analyze();
  if (jsonMode) {
    console.log(JSON.stringify(r, null, 2));
    return;
  }
  if (r.skipped && !verbose) {
    console.log(`SKIP: ${r.reason}`);
    return;
  }
  console.log(toMarkdown(r));
}

main();
