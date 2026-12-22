#!/usr/bin/env node
/**
 * 긱뉴스 데일리 스카우트 (post-pivot).
 *
 * 설계 근거: CEO plan 2026-04-21-geeknews-pipeline-pivot (Task 2)
 * - playbook 매칭 high 관련도 2개 → generateCustomEntry 로 entry 자동 생성 (source="scout")
 * - 워커 매칭 (playbook 외 전체: moneyballscore / blog-autopilot) → hub-dispatch Issue (허브→워커 Push 축)
 * - RSS body 는 wrapExternalContent 로 감싸 prompt injection 방어
 * - Gemini 호출은 lib/gemini-client 의 generateStructured (responseSchema JSON 강제, 5 retry)
 *
 * 사용:
 *   node scripts/scout-geeknews.mjs              — 스카우트 + entry + issue 생성
 *   node scripts/scout-geeknews.mjs --dry-run    — 호출만, 부작용 없음
 *
 * 환경변수:
 *   GEMINI_API_KEY — Gemini API
 *   GH_TOKEN / GITHUB_TOKEN — 크로스 레포 Issue 생성 (moneyballscore)
 */

import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fetchGeekNews, parseAtomFeed, feedCoverage } from "./lib/rss-fetch.mjs";
import { generateStructured, wrapExternalContent } from "./lib/gemini-client.mjs";
import { generateCustomEntry, appendGithubOutput } from "./generate-lesson.mjs";
import { KNOWLEDGE_CATEGORIES } from "./lib/categories.mjs";
import { normalizeOpenIssues, formatBacklogForPrompt } from "./lib/scout-dedup.mjs";
import { normalizeRejectedIssues, formatRejectionsForPrompt } from "./lib/scout-rejections.mjs";
import { buildScoutPrompt } from "./lib/scout-prompt.mjs";
import { planScoutActions, generateSummary } from "./lib/scout-plan.mjs";
import { checkArgs } from "./lib/cli-args.mjs";

checkArgs({ flags: ["--dry-run"], usage: "node scripts/scout-geeknews.mjs [--dry-run]  (인자가 없으면 글과 이슈를 바로 생성)" });

const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");

const PROJECTS = [
  {
    id: "playbook",
    repo: "kkyu92/playbook",
    name: "playbook",
    direction: `개인 비공개 지식 허브 + 프로젝트 관제탑 (Claude Code 하네스).
- Karpathy LLM Wiki 패턴 (raw-sources/, docs/solutions/, content/, INDEX.md)
- 허브-워커 복리 자동화 (워커 lesson/error dispatch → 허브 cross-update → ambient 배포)
- LLM 출력 검증 파이프라인 (MDX validation 루프, Zod schema, Gemini retry)
- JIT 의미 검색 (Xenova multilingual-e5-small, 로컬 임베딩)
- 드리프트 감지 (4-Level: 메모리 / 존재 / 작동 / 완전성)
- Next.js 16 + MDX + Tailwind + Vercel + GitHub Actions + Gemini
- Android AI 생태계 (신규 카테고리 android-ai, 2026-05-19 시드 10 entry)
관심: AI 에이전트 하네스, 지식 그래프, prompt engineering, 가드 테스트, 자동화 워크플로, Android AI 개발 (Gemini Nano, AICore, MediaPipe, ML Kit, Jetpack Compose AI, Genkit, on-device LLM 양자화, Android Studio AI, Firebase AI Logic)`,
  },
  {
    id: "moneyballscore",
    repo: "kkyu92/moneyballscore",
    name: "moneyballscore",
    direction: `KBO 야구 예측 워커 (playbook 의 1번 워커).
- 데이터 수집 파이프라인 (KBO 공식 사이트 scraper, 경기 정보)
- DB 기반 분석 엔진 (recent form, H2H, asOfDate 필터)
- Sentry 관측 + PII 스크러빙 + beforeSend 훅
- Telegram 알림 + 픽 로직
- Node.js + pnpm + Vitest
- 실 상용 워커 — playbook 에 lesson:/error dispatch 발생 소스
실행 환경: Vercel + Supabase + GitHub Actions self-hosted runner (home-mbp, macOS). 직접 운영하는 Linux 서버/컨테이너 없음
관심: 데이터 파이프라인, 관측 / silent 실패 방어, CI race condition, LLM 기반 분석, 시계열 데이터`,
  },
  {
    id: "blog-autopilot",
    repo: "kkyu92/blog-autopilot",
    name: "blog-autopilot",
    direction: `키워드 트렌드 기반 블로그 자동화 워커 (playbook 의 2번 워커).
- 트렌드 수집 파이프라인 (Google Trends + 4-source AS aggregator: 부동산뉴스 / 정책브리핑 / 청약Home)
- Claude API 기반 콘텐츠 생성 (6 niches, 300+ 단어, 자연 SEO)
- SQLite 발행 추적 + semantic dedup (Xenova multilingual-e5-small 로컬 임베딩)
- Blogger API v3 자동 발행 (8 슬롯/일, OAuth 토큰 관리)
- Next.js 15 + better-sqlite3 + GitHub Actions self-hosted runner (home-mbp)
- 실 상용 워커 — Phase 1 운영 중 (2026-04-27 첫 풀 발행 9건 cover)
실행 환경: GitHub Actions self-hosted runner (home-mbp, macOS) + 로컬 SQLite. 직접 운영하는 Linux 서버 없음, 자체 도메인 메일 발송 없음 (발행은 Blogger API)
관심: 키워드 트렌드 분석, semantic dedup, 자동 콘텐츠 파이프라인, self-hosted runner, OAuth 토큰 만료 관리, 4-source aggregation`,
  },
];

// ─── Gemini 매칭 (wrapExternalContent + responseSchema) ──────────

// Gemini 가 본 articles 와 실제 dispatch 대상 articles 가 일치해야 함.
// articleList 만 slice 하고 articles 배열은 그대로 두면 Gemini 가 본 적 없는
// article_index (31+) 환각 시 실 articles 배열 안에서 valid 조회되어 silent dispatch.
// articles 자체를 cap 으로 잘라 prompt 와 dispatch 영역을 1:1 일치시킴.
const ARTICLES_CAP = 30;

async function scoutArticles(articles, openIssues = [], rejected = []) {
  const articleList = articles
    .map((a, i) => `${i + 1}. [${a.title}] — ${a.description.slice(0, 300)}`)
    .join("\n");

  // Prompt injection 방어: RSS body 를 delimiter 로 감쌈
  const wrappedArticles = wrapExternalContent(articleList, "ARTICLES");

  const projectIds = PROJECTS.map((p) => p.id);

  const schema = {
    type: "array",
    items: {
      type: "object",
      properties: {
        article_index: { type: "integer" },
        article_title: { type: "string" },
        project_id: { type: "string", enum: projectIds },
        relevance: { type: "string", enum: ["high", "medium"] },
        action_title: { type: "string" },
        action_plan: { type: "string" },
        reason: { type: "string" },
        // playbook 매칭 시 지식 카테고리 중 하나 명시 (moneyballscore 는 무시). reports(주간 리포트 폴더)는
        // 후보에서 뺀다 — 넣으면 "리포팅" 주제 기사가 reports 로 분류됨 (cycle 1842).
        // 이 필드 없이 inferCategoryFromText 에 맡기면 "이식 액션" 문장이 harness-engineering
        // 키워드와 우연 매칭되어 쏠림 (실 관찰: 2026-04-22 daily-ingest scout 2/2 harness).
        category: { type: "string", enum: KNOWLEDGE_CATEGORIES },
        // 워커 매칭이 "열린 백로그" 이슈와 같은 테마면 그 이슈 번호, 신규면 0.
        // 스크립트가 같은 워커의 open 목록에 실재하는지 검증 후에만 채택 (lib/scout-dedup.mjs).
        duplicate_of: { type: "integer" },
      },
      required: ["article_index", "project_id", "relevance", "action_title", "action_plan", "reason"],
    },
    maxItems: 6,
  };

  const prompt = buildScoutPrompt({
    projects: PROJECTS,
    wrappedArticles,
    backlogText: formatBacklogForPrompt(openIssues),
    rejectionsText: formatRejectionsForPrompt(rejected),
    categories: KNOWLEDGE_CATEGORIES,
  });

  return await generateStructured({
    prompt,
    responseSchema: schema,
    validate: (p) => {
      if (!Array.isArray(p)) return "not array";
      return p.every(
        (m) =>
          typeof m.article_index === "number" &&
          PROJECTS.some((proj) => proj.id === m.project_id) &&
          m.action_title &&
          m.action_plan,
      ) || "invalid match shape";
    },
  });
}

// ─── 워커 후보 Issue (playbook 허브에 백로그로 축적, 워커 리포 직접 오염 방지) ─────────
//
// 2026-07-10 pivot: 이전에는 워커 리포 (blog-autopilot, moneyballscore) 로 직접 dispatch 했으나,
// 워커 이슈 목록이 Scout 아이디어로 오염되는 문제 발생 (blog-autopilot 32건 누적).
// 이제 hub (playbook) 에 `scout-idea` + `worker/${id}` 라벨로 백로그 축적 → 사용자 검토 후
// 채택 판정된 것만 별도 워커 dispatch (또는 skill 실행).

const HUB_REPO = "kkyu92/playbook";

function createDispatchIssue(match, article) {
  const project = PROJECTS.find((p) => p.id === match.project_id);
  if (!project) return;

  const today = new Date().toLocaleDateString("ko-KR", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });

  const title = `🔭 [Scout/${project.id}] ${match.action_title}`;
  const body = `## 긱뉴스 스카우트 — ${today}

### 대상 워커
- **프로젝트**: \`${project.id}\` (${project.repo})

### 원본 기사
- **제목**: ${article.title}
- **링크**: ${article.link}
- **관련도**: ${match.relevance}

### 왜 이 프로젝트에 relevant 한가
${match.reason}

### 이식/반영 계획
${match.action_plan}

---
> 🤖 자동 생성 by \`scout-geeknews.mjs\` — 긱뉴스 데일리 스카우트
> 채택 시: 워커 리포 dispatch 또는 skill 실행 → 이 이슈 close`;

  if (dryRun) {
    console.log(`   [DRY] Issue to ${HUB_REPO} (target=${project.id}): ${title}`);
    return;
  }

  const tmpDir = fs.mkdtempSync(path.join(process.env.RUNNER_TEMP || "/tmp", "scout-"));
  const tmpFile = path.join(tmpDir, "body.md");
  fs.writeFileSync(tmpFile, body);

  try {
    // 라벨 사전 생성 (idempotent, 실패 무시)
    for (const [name, color, desc] of [
      ["scout-idea", "1d76db", "Scout 이 자동 감지한 이식 후보 (허브 백로그)"],
      [`worker/${project.id}`, "0e8a16", `대상 워커: ${project.id}`],
    ]) {
      try {
        execFileSync(
          "gh",
          ["label", "create", name, "--repo", HUB_REPO, "--color", color, "--description", desc],
          { encoding: "utf-8", timeout: 15000, stdio: "pipe" },
        );
      } catch { /* already exists */ }
    }

    const result = execFileSync(
      "gh",
      [
        "issue", "create",
        "--repo", HUB_REPO,
        "--title", title,
        "--body-file", tmpFile,
        "--label", `scout-idea,worker/${project.id}`,
      ],
      { encoding: "utf-8", timeout: 30000 },
    );
    console.log(`   ✅ Issue (hub backlog): ${result.trim()}`);
  } catch (err) {
    console.error(`   ❌ Issue 실패 (${HUB_REPO}): ${err.message}`);
  } finally {
    try { fs.unlinkSync(tmpFile); fs.rmdirSync(tmpDir); } catch {}
  }
}

// ─── 피드백 루프: 열린 백로그 조회 + 재등장 코멘트 ─────────────────
//
// 2026-12-10 cycle 1627: open scout-idea 68건 누적 (같은 테마 변주가 매일 새 이슈).
// 생성기가 자기 출력을 참조하도록 루프를 닫음 — 중복이면 신규 이슈 대신 기존 이슈에
// "재등장" 코멘트 (재등장 횟수 = 우선순위 신호로 전환).

function fetchOpenScoutIssues() {
  try {
    const out = execFileSync(
      "gh",
      [
        "issue", "list",
        "--repo", HUB_REPO,
        "--state", "open",
        "--label", "scout-idea",
        "--limit", "300",
        "--json", "number,title,labels",
      ],
      { encoding: "utf-8", timeout: 30000, stdio: ["ignore", "pipe", "pipe"] },
    );
    return normalizeOpenIssues(JSON.parse(out));
  } catch (err) {
    // fail-soft: 조회 실패 시 dedup 없이 기존 동작 (이슈 생성) 유지 — 경고만
    console.warn(`   ⚠️ open scout-idea 조회 실패 → dedup 비활성: ${err.message}`);
    return [];
  }
}

// cycle 1706: 닫힌(not planned) 이슈의 triage 사유를 프롬프트로 되먹임 (lib/scout-rejections.mjs).
// --limit 는 조회 범위일 뿐 — 프롬프트에 들어가는 양은 formatRejectionsForPrompt 가 자른다.
function fetchRejectedScoutIssues() {
  try {
    const out = execFileSync(
      "gh",
      [
        "issue", "list",
        "--repo", HUB_REPO,
        "--state", "closed",
        "--label", "scout-idea",
        "--search", "reason:\"not planned\" sort:updated-desc",
        "--limit", "100",
        "--json", "number,title,labels,stateReason,closedAt,comments",
      ],
      { encoding: "utf-8", timeout: 60000, stdio: ["ignore", "pipe", "pipe"], maxBuffer: 32 * 1024 * 1024 },
    );
    return normalizeRejectedIssues(JSON.parse(out));
  } catch (err) {
    // fail-soft: 조회 실패 시 기각 사례 없이 진행 — 경고만
    console.warn(`   ⚠️ 기각 scout-idea 조회 실패 → 기각 사례 미반영: ${err.message}`);
    return [];
  }
}

function commentReappearance(dup, match, article) {
  const body = `🔁 **재등장** — 같은 테마가 새 기사에서 다시 감지됨 (${dup.via}${dup.score ? ` ${dup.score.toFixed(2)}` : ""})

- **기사**: ${article.title}
- **링크**: ${article.link}
- **이번 액션 제안**: ${match.action_title} (${match.relevance})

${match.action_plan}

> 🤖 scout-geeknews.mjs dedup — 신규 이슈 대신 기존 백로그에 누적. 재등장 횟수 = 우선순위 신호.`;

  if (dryRun) {
    console.log(`   [DRY] 재등장 코멘트 → #${dup.number} (${dup.via}): ${match.action_title}`);
    return;
  }
  try {
    execFileSync(
      "gh",
      ["issue", "comment", String(dup.number), "--repo", HUB_REPO, "--body", body],
      { encoding: "utf-8", timeout: 30000, stdio: "pipe" },
    );
    console.log(`   🔁 재등장 → #${dup.number} (${dup.via}): ${match.action_title}`);
  } catch (err) {
    // 코멘트 실패 시 이슈 생성으로 폴백하지 않음 (중복 재생산 방지) — 로그만
    console.error(`   ❌ 재등장 코멘트 실패 #${dup.number}: ${err.message}`);
  }
}

// 실행 간격 — cloudflare-worker/src/worker.ts 의 daily-ingest dispatch 주기와 같아야 한다 (현재 UTC 21시 하루 1회).
const SCOUT_INTERVAL_HOURS = Number(process.env.SCOUT_INTERVAL_HOURS) || 24;

/** 피드가 직전 실행 이후를 다 덮지 못하면 run 경고 + 요약에 놓친 규모를 남긴다 (cycle 1873). */
function reportFeedCoverage(allArticles) {
  const c = feedCoverage(allArticles, { now: Date.now(), intervalHours: SCOUT_INTERVAL_HOURS });
  if (!c) {
    console.log("::warning::피드 published 를 하나도 읽지 못해 커버리지 측정 불가 — 피드 형식 변경 의심");
    return;
  }
  const line = `피드 커버리지 ${Math.round(c.ratio * 100)}% — ${allArticles.length}건이 ${c.spanHours.toFixed(1)}시간치, 실행 간격 ${SCOUT_INTERVAL_HOURS}시간 → 평가 못 한 기사 약 ${c.estimatedMissed}건`;
  console.log(`   📏 ${line}`);
  if (c.estimatedMissed > 0) {
    console.log(`::warning::${line} (피드는 최신 20개만 줌 — 실행을 더 자주 하지 않으면 회복 불가)`);
    if (process.env.GITHUB_STEP_SUMMARY) {
      fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `\n> ⚠️ ${line}\n\n`);
    }
  }
}

// ─── Main ─────────────────────────────────────────────────────

async function main() {
  console.log("🔭 긱뉴스 데일리 스카우트 시작...\n");

  console.log("1️⃣ RSS 피드...");
  const xml = await fetchGeekNews();
  const allArticles = parseAtomFeed(xml);
  const articles = allArticles.slice(0, ARTICLES_CAP);
  console.log(`   ${allArticles.length}개 기사 파싱 → ${articles.length}개 cap 적용\n`);
  reportFeedCoverage(allArticles);

  if (articles.length === 0) {
    console.log("ℹ️ 기사 없음. 종료.");
    return;
  }

  const openIssues = fetchOpenScoutIssues();
  console.log(`   열린 scout-idea 백로그: ${openIssues.length}건 (dedup 참조)\n`);

  const rejected = fetchRejectedScoutIssues();
  console.log(`   기각 사례: ${rejected.length}건 (프롬프트 반영)\n`);

  console.log("2️⃣ Gemini 매칭...");
  const matches = await scoutArticles(articles, openIssues, rejected);
  console.log(`   📊 ${matches.length}개 매칭\n`);

  // 분기 (lib/scout-plan.mjs — 순수 로직):
  // - playbook high 중 article_index 유효한 상위 2개 → entry 자동 생성 (medium drop)
  // - 워커 → open 백로그 중복이면 재등장 코멘트 / 같은 실행 내 중복이면 skip / 아니면 신규 Issue
  const plan = planScoutActions(matches, articles, openIssues);
  for (const { match, reason } of plan.skipped) {
    console.warn(`   ⚠️ skip ${match.project_id} "${match.action_title}" — ${reason}. Gemini 환각 가능성`);
  }

  console.log(`3️⃣ playbook entry 생성: ${plan.playbook.length}개`);
  const entriesCreated = [];
  for (const { match: m, article } of plan.playbook) {
    console.log(`\n   🎓 ${m.action_title}`);
    if (dryRun) {
      console.log("   [DRY] skip entry 생성");
      continue;
    }
    try {
      const extraContext = `긱뉴스 원본 기사:
- 제목: ${article.title}
- 링크: ${article.link}
- 요약: ${article.description.slice(0, 400)}

이식 계획 (scout 분석):
${m.action_plan}`;
      // category: Gemini 가 제안한 값 우선 (responseSchema enum 으로 KNOWLEDGE_CATEGORIES 강제).
      // 없으면 generateCustomEntry 내부의 inferCategoryFromText 로 fallback.
      const result = await generateCustomEntry({
        topicText: m.action_title,
        category: m.category,
        extraContext,
        source: "scout",
        sourceUrl: article.link,
      });
      entriesCreated.push({ slug: result.slug, topic: m.action_title });
    } catch (err) {
      console.error(`   ❌ entry 생성 실패: ${err.message}`);
      // E6: workflow 레벨에서 Issue 자동. 여기서는 log + continue.
    }
  }

  console.log(`\n4️⃣ 워커 Issue dispatch: ${plan.workers.length}개 매칭`);
  let workerDispatched = 0;
  let workerReappeared = 0;
  for (const { match: m, article, action, dup } of plan.workers) {
    if (action === "reappear") {
      commentReappearance(dup, m, article);
      workerReappeared++;
    } else if (action === "in-run-dup") {
      console.log(`   ⏭️ 같은 실행 내 중복 skip: ${m.action_title} ≈ ${dup.action_title}`);
    } else {
      createDispatchIssue(m, article);
      workerDispatched++;
    }
  }
  console.log(`   📤 신규 issue: ${workerDispatched} / 재등장 코멘트: ${workerReappeared} / 매칭 ${plan.workers.length}`);

  // GitHub Actions outputs / summary
  const outputs = {
    entries_created: entriesCreated.length,
    dispatch_count: workerDispatched,
    reappear_count: workerReappeared,
  };
  if (entriesCreated.length > 0) {
    outputs.entry_slugs = entriesCreated.map((e) => e.slug).join(",");
  }
  appendGithubOutput(outputs);
  if (process.env.GITHUB_STEP_SUMMARY) {
    fs.appendFileSync(
      process.env.GITHUB_STEP_SUMMARY,
      generateSummary(entriesCreated, plan),
    );
  }

  console.log("\n✅ 스카우트 완료");
}

main().catch((err) => {
  console.error("❌ Fatal:", err);
  process.exit(1);
});
