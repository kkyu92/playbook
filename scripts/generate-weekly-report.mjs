import fs from "fs";
import path from "path";
import { execSync } from "child_process";
import { checkArgs } from "./lib/cli-args.mjs";
import { pathToSlug, selectWeekEntries } from "./lib/weekly-report.mjs";

checkArgs({ usage: "node scripts/generate-weekly-report.mjs (인자 없음 — 주간 리포트를 바로 생성)" });

const MANIFEST_PATH = path.join(process.cwd(), "src", "generated", "content-manifest.json");
const CONTENT_DIR = path.join(process.cwd(), "content");

// 기간 안에 main 에 새로 추가된 content 파일의 slug. git 이 없으면 빈 집합 (날짜 기준만 사용)
function landedSlugsSince(startStr, now) {
  try {
    const out = execSync(
      `git log --since="${startStr}T00:00:00Z" --until="${now.toISOString()}" --diff-filter=A --name-only --format= -- content`,
      { encoding: "utf-8" },
    );
    return new Set(out.split("\n").map(pathToSlug).filter(Boolean));
  } catch (err) {
    console.warn(`⚠️ git log 실패 — 날짜 기준으로만 집계: ${err.message}`);
    return new Set();
  }
}

function main() {
  // Regenerate manifest first
  try {
    execSync("node scripts/generate-content-manifest.mjs", { stdio: "inherit" });
  } catch (err) {
    console.warn(`⚠️ manifest 재생성 실패 — stale manifest 사용: ${err.message}`);
  }

  const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, "utf-8"));
  // WEEKLY_REPORT_NOW: 과거 시점 재현용 (예: 2026-12-13T09:00:00Z)
  const now = process.env.WEEKLY_REPORT_NOW ? new Date(process.env.WEEKLY_REPORT_NOW) : new Date();
  const weekStart = new Date(now);
  // 매주 같은 요일 실행 → 시작일은 6일 전 (7일 전이면 직전 리포트의 마지막 날이 두 리포트에 중복 집계)
  weekStart.setDate(weekStart.getDate() - 6);
  const startStr = weekStart.toISOString().split("T")[0];
  const endStr = now.toISOString().split("T")[0];

  // This week's entries
  const selected = selectWeekEntries(manifest.entries, {
    startStr,
    endStr,
    landedSlugs: landedSlugsSince(startStr, now),
  });
  const weekEntries = selected.map((s) => s.entry);
  const lateSlugs = new Set(selected.filter((s) => s.late).map((s) => s.entry.slug));

  const year = now.getFullYear();
  const weekNum = Math.ceil(
    ((now - new Date(year, 0, 1)) / 86400000 + new Date(year, 0, 1).getDay() + 1) / 7
  );

  // Category breakdown
  const catCounts = {};
  for (const e of weekEntries) {
    catCounts[e.frontmatter.category] = (catCounts[e.frontmatter.category] || 0) + 1;
  }

  // Avg confidence
  const avgConf = weekEntries.length > 0
    ? (weekEntries.reduce((s, e) => s + e.frontmatter.confidence, 0) / weekEntries.length).toFixed(1)
    : "0";

  // Recommendations: categories with 0 entries this week
  const allCats = [...new Set(manifest.entries.map((e) => e.frontmatter.category))];
  const weakCats = allCats.filter((c) => !catCounts[c]);

  // Source mix (이번 주) — pipeline 건강도 지표. scout/gap-pull/manual 분포.
  const sourceCounts = { scout: 0, "gap-pull": 0, manual: 0 };
  for (const e of weekEntries) {
    const src = e.frontmatter.source || "manual";
    if (src in sourceCounts) sourceCounts[src]++;
  }
  const sourceTotal = weekEntries.length;
  const pct = (n) => (sourceTotal === 0 ? 0 : Math.round((n / sourceTotal) * 100));

  const _slug = `reports/week-${year}-${String(weekNum).padStart(2, "0")}`;
  const title = `${year}년 ${weekNum}주차 학습 리포트`;

  const content = `---
title: "${title}"
category: harness-engineering
date: "${endStr}"
tags: [weekly-report, 학습리포트]
confidence: 5
connections: []
status: complete
description: "${startStr} ~ ${endStr} 주간 학습 요약"
type: entry
---

## 이번 주 학습 요약

**기간:** ${startStr} ~ ${endStr}
**학습한 엔트리:** ${weekEntries.length}개${lateSlugs.size > 0 ? ` (그중 ${lateSlugs.size}개는 날짜가 이전이지만 이번 주에 반영)` : ""}
**평균 Confidence:** ${avgConf}/5
**연속 학습:** ${manifest.streak.current}일째

## 카테고리별 학습

${Object.entries(catCounts).length > 0
  ? Object.entries(catCounts).map(([cat, count]) => `- **${cat}**: ${count}개`).join("\n")
  : "- (이번 주 학습 없음)"}

## Source Mix (파이프라인 건강도)

${sourceTotal > 0
  ? `- **scout** (긱뉴스 외부): ${sourceCounts.scout}개 (${pct(sourceCounts.scout)}%)
- **gap-pull** (커버리지 갭 자동): ${sourceCounts["gap-pull"]}개 (${pct(sourceCounts["gap-pull"])}%)
- **manual** (수동): ${sourceCounts.manual}개 (${pct(sourceCounts.manual)}%)`
  : "- (이번 주 엔트리 없음 — 파이프라인 점검 필요)"}

## 이번 주 학습한 엔트리

${weekEntries.length > 0
  ? weekEntries.map((e) => `- [${e.frontmatter.title}](/wiki/${e.slug}) (${e.frontmatter.category}, confidence ${e.frontmatter.confidence}${lateSlugs.has(e.slug) ? `, ${String(e.frontmatter.date).slice(0, 10)} 작성` : ""})`).join("\n")
  : "- (없음)"}

## 다음 주 추천

${weakCats.length > 0
  ? weakCats.slice(0, 3).map((c) => `- **${c}** 카테고리에 아직 이번 주 학습이 없습니다`).join("\n")
  : "- 모든 카테고리에 골고루 학습했습니다!"}
`;

  const dir = path.join(CONTENT_DIR, "reports");
  fs.mkdirSync(dir, { recursive: true });

  const filePath = path.join(dir, `week-${year}-${String(weekNum).padStart(2, "0")}.mdx`);
  if (fs.existsSync(filePath)) {
    console.log(`⚠️  이미 존재: ${filePath}`);
    process.exit(0);
  }

  fs.writeFileSync(filePath, content);
  console.log(`✅ 주간 리포트 생성: ${path.relative(process.cwd(), filePath)}`);

  if (process.env.GITHUB_OUTPUT) {
    fs.appendFileSync(process.env.GITHUB_OUTPUT, `file_path=${path.relative(process.cwd(), filePath)}\n`);
    fs.appendFileSync(process.env.GITHUB_OUTPUT, `title=${title}\n`);
  }
}

main();
