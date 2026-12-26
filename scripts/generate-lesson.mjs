/**
 * Entry 생성 파이프라인.
 *
 * CLI:
 *   suggest          — coverage-analyzer + Gemini 2개 추천 (dev/debug)
 *   auto             — 2개 자동 생성 (gap-pull). daily workflow 가 호출
 *   generate <slug>  — 특정 slug 수동 생성 (source=manual)
 *   generate-custom <topic text>  — 자유 주제 (source=manual default)
 *
 * scout 은 generateCustomEntry 를 직접 import 하여 source="scout" 으로 호출.
 */

import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";

import { generateStructured } from "./lib/gemini-client.mjs";
import { loadMdxEntries } from "./lib/fs-helpers.mjs";
import { validateConnections, MAX_CONNECTIONS, stringifyPreservingOrder } from "./lib/bidirectional-sync.mjs";
import { analyzeCoverage } from "./coverage-analyzer.mjs";
import { KNOWLEDGE_CATEGORIES, CATEGORY_LABELS } from "./lib/categories.mjs";
import { validateMdxContent, detectCollapsedBody, detectTruncatedBody, normalizeNestedHeadings } from "./lib/mdx-validate.mjs";
import { fixAndValidateMermaid } from "./lib/mermaid-fix.mjs";
import { extractFencedBlocks, mapFencedBlocks } from "./lib/md-fences.mjs";
import { parseMermaid } from "./lib/mermaid-parse.mjs";
import { findCodeSyntaxErrors, restoreFStringPlaceholders } from "./lib/code-syntax.mjs";
import { findAssumedImports, findMissingPackages } from "./lib/example-packages.mjs";
import { findOutputMismatches, findUncheckedLanguageOutputs, findUnverifiableOutputs } from "./lib/example-run.mjs";
import { CURRENT_MODEL_IDS, findRetiredModelUsage } from "./lib/retired-models.mjs";
import { generateWithValidation } from "./lib/llm-gen-validate.mjs";
import { ENTRY_FORMAT_INSTRUCTIONS, parseEntryResponse } from "./lib/entry-response.mjs";
import { findNearDuplicateSlug, formatExistingTitlesForPrompt, formatRejectedTopics } from "./lib/entry-dedup.mjs";
import { findNearestSemantic, SEMANTIC_MIN_SCORE } from "./lib/semantic-dup.mjs";
import { loadRejections, pruneRejections, mergeRejections, saveRejections } from "./lib/gap-pull-rejections.mjs";
import { activeSlugs, duplicatePool, resolveMergeTarget } from "./lib/archived-links.mjs";
import { findUnsourcedIdentifiers, findUnsourcedClaims } from "./lib/unsourced-identifiers.mjs";
import { stripYearAnchorCliche } from "./lib/year-anchor-cliche.mjs";
import { buildMentionIndex, linkSlugMentions } from "./lib/slug-mentions.mjs";
import { isMain } from "./lib/is-main.mjs";

const CONTENT_DIR = path.join(process.cwd(), "content");
// 프롬프트의 "올해" 는 실행 시점에서 계산 — 상수로 박으면 1월 1일부터 생성 엔트리가 작년 기준으로 쓰인다
// (머니볼 cycle 4313~4318 연도 전환 하드코딩 결함과 같은 유형, 허브 cycle 1644).
const CURRENT_YEAR = new Date().getFullYear();
// 본문 마지막 소절 — 프롬프트 지시와 응답 파서(끝 표시를 빠뜨린 응답의 완성 판정, cycle 1944)가 같은 값을 본다
const FINAL_SECTION = { heading: "## 실전 체크리스트", minItems: 5 };
const MANIFEST_PATH = path.join(process.cwd(), "src", "generated", "content-manifest.json");
const SEARCH_HITS_PATH = path.join(process.cwd(), "data", "search-hits.json");
const GAP_REJECTED_PATH = path.join(process.cwd(), "data", "gap-pull-rejected.json");

export function appendGithubOutput(entries) {
  if (!process.env.GITHUB_OUTPUT) return;
  const lines = Object.entries(entries).map(([k, v]) => {
    const str = String(v).replace(/[\r\n]+/g, " ").trim();
    return `${k}=${str}\n`;
  }).join("");
  fs.appendFileSync(process.env.GITHUB_OUTPUT, lines);
}

// ─── Manifest ──────────────────────────────────────────────────

function regenerateManifest() {
  try {
    execSync("node scripts/generate-content-manifest.mjs", { stdio: "inherit" });
  } catch (err) {
    console.warn(`⚠️  Manifest regen warnings — continuing: ${err.message}`);
  }
}

/** JIT 검색에 한 번이라도 걸린 slug — gap-pull 수요 신호 (cycle 1697). 없거나 깨지면 undefined = 수요 무시. */
function loadHitSlugs() {
  try {
    return Object.keys(JSON.parse(fs.readFileSync(SEARCH_HITS_PATH, "utf-8")).hits || {});
  } catch {
    return undefined;
  }
}

function loadManifest() {
  try {
    return JSON.parse(fs.readFileSync(MANIFEST_PATH, "utf-8"));
  } catch {
    return { entries: [], graph: { nodes: [], edges: [] } };
  }
}

// ─── 양방향 파일 write ──────────────────────────────────────────

/**
 * newEntry 의 connections 각각에 역방향 링크를 추가하고 MAX_CONNECTIONS cap 초과 시
 * 가장 오래된 connection 을 축출한다. workingMap 을 직접 변이(mutation)하며 evictions 반환.
 *
 * 축출 기준: last_verified > date 로 정렬, 가장 오래된 것 우선 (신규 진입 보호).
 */
export function addBacklinksWithCap(workingMap, newEntry) {
  const evictions = [];
  for (const targetSlug of newEntry.frontmatter.connections) {
    const target = workingMap.get(targetSlug);
    if (!target) continue;
    // 역링크 1개로 밀려나는 기존 연결은 최대 1개. 병합·통합으로 이미 cap 을 넘은 entry(cycle 1920
    // 실측 8편, 16~22개)를 15개까지 한꺼번에 깎으면 사람이 합친 연결 4~7개가 지워진다
    const limit = Math.max(MAX_CONNECTIONS, target.newConnections.length);
    if (!target.newConnections.includes(newEntry.slug)) {
      target.newConnections.push(newEntry.slug);
    }
    while (target.newConnections.length > limit) {
      const candidates = target.newConnections
        .filter((s) => s !== newEntry.slug)
        .map((slug) => {
          const ent = workingMap.get(slug)?.original;
          const lv = ent?.frontmatter?.last_verified || ent?.frontmatter?.date || "1970-01-01";
          return { slug, lv };
        })
        .sort((a, b) => a.lv !== b.lv ? a.lv.localeCompare(b.lv) : b.slug.localeCompare(a.slug));
      if (candidates.length === 0) break;
      const toEvict = candidates[0].slug;
      target.newConnections = target.newConnections.filter((s) => s !== toEvict);
      const other = workingMap.get(toEvict);
      if (other) other.newConnections = other.newConnections.filter((s) => s !== target.slug);
      evictions.push({ from: target.slug, evicted: toEvict });
    }
  }
  return evictions;
}

/**
 * @param {object} newEntry — { slug, category, topicSlug, frontmatter, body }
 * @returns {{ newPath: string, updatedFiles: string[], evictions: Array }}
 */
function persistNewEntryWithSync(newEntry) {
  const dir = path.join(CONTENT_DIR, newEntry.category);
  fs.mkdirSync(dir, { recursive: true });
  const newPath = path.join(dir, `${newEntry.topicSlug}.mdx`);

  if (fs.existsSync(newPath)) {
    throw new Error(`File already exists: ${newPath}`);
  }

  // stringifyPreservingOrder 는 기존 raw 에서 frontmatter 순서를 보존하는 함수이지만
  // 신규 파일은 보존할 기존 순서가 없으므로 regex 통과용 최소 dummy raw 를 전달한다.
  const newRaw = stringifyPreservingOrder(
    `---\n\n---\n`,
    newEntry.frontmatter,
    `\n${newEntry.body}`,
  );
  fs.writeFileSync(newPath, newRaw);

  const allEntries = loadMdxEntries(CONTENT_DIR);
  const workingMap = new Map(allEntries.map((e) => [e.slug, {
    slug: e.slug,
    original: e,
    newConnections: Array.isArray(e.frontmatter.connections)
      ? [...e.frontmatter.connections]
      : [],
  }]));

  const evictions = addBacklinksWithCap(workingMap, newEntry);

  const updatedFiles = [];
  for (const w of workingMap.values()) {
    const before = Array.isArray(w.original.frontmatter.connections)
      ? w.original.frontmatter.connections
      : [];
    const after = w.newConnections;
    const changed =
      before.length !== after.length || before.some((s, i) => s !== after[i]);
    if (!changed) continue;
    const newFm = { ...w.original.frontmatter, connections: after };
    const updatedRaw = stringifyPreservingOrder(w.original.raw, newFm, w.original.body);
    fs.writeFileSync(w.original.path, updatedRaw);
    updatedFiles.push(w.original.path);
  }

  return { newPath, updatedFiles, evictions };
}

// ─── Entry 생성 Core ──────────────────────────────────────────

// 3자 이하 영문 키워드 ("ci", "rag", "ops", "mcp") 는 단어 단위로만 매칭 — 부분 문자열이면
// "storage"→rag, "decision"→ci, "loops"→ops 처럼 엉뚱한 카테고리로 끌려간다 (cycle 1672).
// 그보다 긴 영문 키워드는 "agents"/"prompting" 같은 변형을 잡도록 부분 문자열 유지, 한글은 조사가
// 붙으므로 항상 부분 문자열.
function keywordMatches(lowerText, keyword) {
  if (!/^[a-z0-9]{1,3}$/.test(keyword)) return lowerText.includes(keyword);
  return new RegExp(`(^|[^a-z0-9])${keyword}([^a-z0-9]|$)`).test(lowerText);
}

const CATEGORY_KEYWORDS = {
  "prompt-engineering": ["프롬프트", "prompt", "system prompt"],
  "context-engineering": ["컨텍스트", "context", "window", "토큰"],
  "harness-engineering": ["하네스", "harness", "방법론", "워크플로우", "skill", "slash", "agent"],
  agents: ["에이전트", "agent", "tool", "mcp", "function calling"],
  evaluation: ["평가", "eval", "벤치마크", "환각", "hallucination"],
  infrastructure: ["인프라", "서빙", "캐싱", "게이트웨이", "배포", "ci", "workflow", "github action"],
  "frontend-ai": ["프론트", "react", "next", "frontend", "react native"],
  "project-ops": ["ops", "프로젝트", "관리", "release", "monorepo"],
  "data-engineering": ["data", "etl", "파이프라인", "pipeline", "embedding", "vector", "rag"],
};

/**
 * 생성할 글의 카테고리 확정. 지정값이 지식 카테고리가 아니면 (reports·오타·빈 값) 주제 텍스트로 추론한다.
 * scout 은 Gemini 응답의 category 를 그대로 넘기므로 enum 을 좁힌 것만으로는 다른 호출측·구버전 응답을
 * 못 막는다 — 저장 직전 이 한 곳에서 거른다 (cycle 1842: reports/ 에 지식 글 초안 8편).
 */
export function resolveEntryCategory(category, topicText) {
  if (category && KNOWLEDGE_CATEGORIES.includes(category)) return category;
  return inferCategoryFromText(topicText);
}

export function inferCategoryFromText(topicText) {
  const lower = topicText.toLowerCase();
  let best = "harness-engineering";
  let score = 0;
  for (const [cat, ks] of Object.entries(CATEGORY_KEYWORDS)) {
    const s = ks.filter((k) => keywordMatches(lower, k)).length;
    if (s > score) { score = s; best = cat; }
  }
  return best;
}

/**
 * slug 에서 category prefix 제거 (붙어있든 대시로 분리됐든).
 * Gemini 가 프롬프트 무시하고 slug 에 category 넣은 경우 방어.
 * 예: cat="harness-engineering"
 *   "harness-engineering-foo" → "foo"
 *   "harness-engineeringfoo"  → "foo"  (붙은 케이스)
 *   "foo"                      → "foo"  (정상, no-op)
 */
export function stripCategoryPrefix(slug, cat) {
  if (!slug || !cat) return slug;
  if (!slug.startsWith(cat)) return slug;
  const rest = slug.slice(cat.length);
  // 붙은 경우는 남은 첫 단어가 4자 이상일 때만 자른다 — 카테고리 이름으로 시작하는 단어
  // (cat=evaluation 의 "evaluations-at-scale", cat=agents 의 "agentsdk-intro") 를
  // "s-at-scale"·"dk-intro" 로 망가뜨리지 않게 (cycle 1953 실물 대조)
  if (rest && !rest.startsWith("-") && rest.split("-")[0].length < 4) return slug;
  // dash 분리든 붙어있든 cat 길이 만큼 자른 후 앞 dash 제거
  const stripped = rest.replace(/^-+/, "");
  // 너무 짧아지면 (의도적 포함일 수도) 원본 유지
  if (stripped.length < 3) return slug;
  return stripped;
}

/** Gemini 가 준 slug 를 ASCII kebab 60자 이내로 정리. 빈 문자열 가능 (호출측이 fallback). */
export function normalizeSlug(raw) {
  return (raw || "")
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, "")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60)
    .replace(/-$/, "");
}

export function slugifyTitle(title) {
  // ASCII kebab. 한글 제거 후 fallback. Gemini 가 "slug" 필드를 생성하지만 validation + fallback.
  return title
    .toLowerCase()
    .replace(/[가-힣]+/g, "")
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60)
    .replace(/-$/, "") || "untitled";
}

/**
 * 본문의 ```mermaid 블록마다 fixAndValidateMermaid 적용.
 * 치환은 함수 replacer 로 — 문자열 replacement 는 `$'`·`$&`·`$$` 를 특수 패턴으로 해석해
 * 블록 안에 그 문자가 있으면 뒤쪽 본문이 복제·오염된다 (cycle 1685).
 */
export function applyMermaidAutoFix(body) {
  const issues = [];
  let autoFixed = false;
  // ``` 와 ~~~ 둘 다, ~~~ 안의 ```mermaid 예시는 건드리지 않는다 (cycle 1932)
  const out = mapFencedBlocks(body, (block) => {
    if (block.lang !== "mermaid") return null;
    const result = fixAndValidateMermaid(block.code + "\n");
    for (const e of result.errors) issues.push(`Mermaid line ~${e.line}: ${e.message}`);
    if (!result.autoFixed) return null;
    autoFixed = true;
    // 목록 들여쓰기·인용 표시(`> `)를 코드 줄마다 되돌린다 — 빠지면 목록/인용이 끊겨 블록이 깨진다 (cycle 1939)
    const fixed = result.fixed
      .replace(/\n$/, "")
      .split("\n")
      .map((l) => block.prefix + l)
      .join("\n") + "\n";
    return block.openLine + "\n" + fixed + (block.closeLine == null ? "" : block.closeLine + "\n");
  });
  return { body: out, autoFixed, issues };
}

/**
 * 파일명 충돌 시 `-xxxx` 접미사. manifest 만 보면 manifest 재생성 실패(경고 후 계속)나
 * 같은 실행 안 직전 생성분 때문에 낡은 목록으로 판단해, 디스크에 이미 있는 파일에서
 * persist 가 "File already exists" 로 죽는다 — 디스크 존재도 같이 본다 (cycle 1685).
 */
export function resolveCollisionSlug(topicSlug, cat, existingSlugs, fileExists) {
  if (!existingSlugs.includes(`${cat}/${topicSlug}`) && !fileExists(`${cat}/${topicSlug}`)) return topicSlug;
  return `${topicSlug}-${Date.now().toString(36).slice(-4)}`;
}

/**
 * Gemini 1 call 로 본문 + 메타 전부 생성. 본문은 JSON 밖에서 받는다 (이유는 lib/entry-response.mjs).
 *
 * 입력: topicText, category, existingSlugs (pool for connections), extraContext (scout 시 RSS 정보)
 * 출력: { title, description, tags, slug, connections, body }
 */
async function generateEntryPayload({ topicText, category, existingSlugs, extraContext }) {
  const catLabel = CATEGORY_LABELS[category] || category;
  const slugList = existingSlugs.map((s) => `- ${s}`).join("\n");

  const basePrompt = `당신은 기술 블로그 작가입니다. 아래 주제로 위키 엔트리를 작성하세요.

## 주제
${topicText}

## 카테고리
${catLabel}

${extraContext ? `## 참고 컨텍스트\n${extraContext}\n` : ""}

## Existing entry slugs (connections 후보)
${slugList || "(없음)"}

## 요구사항

1. body (마크다운 본문):
   - 인사말/자기소개 없이 바로 시작
   - 핵심 개념부터 (왜 중요한지)
   - 실제 동작하는 코드 예제 (카테고리에 맞는 언어)
   - Mermaid 다이어그램 1개 이상 (\`\`\`mermaid 코드 블록)
   - 최신 동향 반영 (지금은 ${CURRENT_YEAR}년). 단 title·description·본문 어디에도 "${CURRENT_YEAR}년 현재," 같은 연도 고정 표현을 쓰지 마라 (해가 바뀌면 엔트리가 낡아 보인다 — 작성 시점은 frontmatter date 가 기록한다). 사건·발표 시점 같은 사실 날짜는 써도 된다
   - 중간에 "## 트레이드오프" 섹션: 이 패턴/접근의 장단점 3~5개. 각 항목에 "언제 좋고/언제 나쁜지" 명시 (다른 엔트리가 이 문서를 참조할 때 판단 근거)
   - 마지막에 "${FINAL_SECTION.heading}" 섹션: 이 지식을 프로젝트에 적용할 때 검증할 항목 ${FINAL_SECTION.minItems}~7개 (구체적 / 측정 가능 / 체크박스 형식 "- [ ] ...")
   - 1인칭 학습 관점 금지 — "이해했는가?" "공부해보라" 같은 표현 금지. 프로젝트 지식 그래프의 노드 관점으로 작성.
   - 한국어 + 영어 기술 용어 원문
   - 2000-3000자
   - CVE·GHSA 같은 식별자는 주제나 참고 컨텍스트에 그대로 나온 것만 쓴다. 번호를 지어내지 마라 (생성 후 검사에서 거부됨). 예시가 필요하면 코드 블록 안에서만
   - title·description 의 버전 붙은 제품/모델명 (예: "Xxx 5.2", "Xxx-4") 과 퍼센트·금액 수치는 주제나 참고 컨텍스트에 나온 것만 쓴다 (생성 후 검사에서 거부됨). 없으면 수치 없이 서술
   - 본문에서 다른 위키 글을 가리킬 때는 \`agents/foo\` 같은 코드 글씨가 아니라 [글 제목](/wiki/category/slug) 링크로 쓴다
   - h2(##), h3(###) 적절히 사용
   - MDX 문법 제약:
     * HTML void 태그는 self-closing (<br />, <hr />, <img />)
     * {중괄호} 는 인라인 코드(\`) 로 감싸거나 괄호()로 교체 (JSX expression 파싱 방지)
     * <숫자 (예: <3) 는 공백 추가(< 3) 또는 인라인 코드
     * Mermaid subgraph 이름 공백은 id ["Label"] 형식
     * 위 중괄호·부등호 규칙은 본문에만 적용한다. 코드 블록 안은 원래 문법 그대로 쓴다 (f"{name}" 을 f"(name)" 으로 바꾸면 거부됨, \${{ github.sha }}, actions/checkout@v7, i < 5)
   - 코드 예제의 LLM 모델 ID 는 현행만 쓴다 (${CURRENT_MODEL_IDS}). claude-3-*, gpt-4o, gpt-3.5-turbo, gemini-pro, gemini-1.5-* 는 생성 후 검사에서 거부됨
   - Gemini 호출 예제: google-genai (\`from google import genai\`) / @google/genai 만 쓴다. google.generativeai 는 지원 종료. gemini-*-latest 별칭과 캐시 API 는 클라이언트에 http_options={"api_version": "v1beta"} 를 줘야 한다 (생성 후 검사에서 거부됨)
   - Claude 호출 예제: 응답은 content 에서 type 이 "text" 인 블록을 골라 읽고 (content[0] 은 thinking 블록일 수 있음), temperature·top_p·budget_tokens 는 넣지 않는다 (400 오류)
   - 예제에서 import 하거나 설치하는 npm·PyPI 패키지는 실제로 있는 이름만 쓴다 (생성 후 레지스트리에서 확인해 거부됨). 소개하는 제품의 패키지 이름을 모르면 지어내지 말고 표준 라이브러리나 알려진 패키지로 쓴다. "가정된 SDK", "Hypothetical" 주석을 붙여도 거부됨. 제품의 API 주소·클래스·메서드도 원문에서 확인한 것만 쓴다 (주소를 지어내면 API 키가 남의 서버로 간다)
   - 코드 블록은 표기한 언어의 문법에 맞아야 한다 (생성 후 검사에서 거부됨). 의사코드는 \`\`\`text, 주석 있는 JSON 은 \`\`\`jsonc. 코드 안에 \`\`\` 가 들어가면 바깥 펜스를 백틱 4개로
   - python 예제를 표준 라이브러리만으로 실행되게 쓰면, 바로 뒤에 \`\`\`text 블록으로 그 실행 출력을 붙인다 (생성 후 실제로 실행해 대조하고, 다르거나 출력 블록이 없으면 거부됨). 입력은 주제의 동작이 실제로 일어나게 짠다: 분배 예제면 작업이 둘 이상에 나뉘고, 충돌 해결 예제면 쓰기가 실제로 겹치고, 분기 예제면 양쪽 경로가 모두 실행되게. 출력이 의도와 다르면 출력 블록이 아니라 코드를 고친다. 외부 패키지(pyspark·pandas 등)나 os·subprocess·sqlite3 처럼 실행 대조를 안 하는 모듈을 쓰는 예제에는 출력 블록을 붙이지 않는다 — 실행해 볼 수 없어 지어낸 출력이 되고, 생성 후 거부된다. javascript·typescript 등 python 이 아닌 언어의 예제와 도구 실행 결과(CLI 진단 보고서 등)에도 출력 블록을 붙이지 않는다 — 같은 이유로 거부된다

2. title: 구어체/요청문 제거, "핵심 키워드 — 부제" 형식
3. description: 한 줄 요약
4. tags: 영문 키워드 3-6개 (카테고리 자동 추가되므로 생략), 한국어 금지
5. slug: kebab-case 영문 60자 이내. **카테고리명 (${category}) 은 slug 에 절대 포함 금지** — 파일 경로는 자동으로 \`${category}/slug\` 로 구성됨. 예: category=harness-engineering 인데 주제가 "Claude Harness 책임감 있는 코딩" 이면 slug 는 "responsible-coding-with-claude" (o), "harness-engineering-responsible-coding" (x)
6. connections: 위 existing slugs 리스트에서 관련성 높은 것 **5~7개 선택**. 정확한 형식 (category/topic-slug). 리스트에 없는 slug 는 절대 생성하지 말 것. 최소 3개 필수.

${ENTRY_FORMAT_INSTRUCTIONS}`;

  const mentionIndex = buildMentionIndex(loadMdxEntries(CONTENT_DIR));
  return await generateWithValidation({
    basePrompt,
    generate: (prompt) =>
      generateStructured({
        prompt,
        parse: (text) => parseEntryResponse(text, { finalSection: FINAL_SECTION }),
        validate: (p) => {
          if (!p.body) return "body missing";
          // 원문에 없는 CVE/GHSA → 재생성 (cycle 1647 — cycle 1646 의 지어낸 CVE entry 재발 차단)
          const sourceText = `${topicText}\n${extraContext || ""}`;
          const unsourced = findUnsourcedIdentifiers(p, sourceText);
          if (unsourced.length > 0) return `원문에 없는 식별자: ${unsourced.join(", ")}`;
          // 제목·설명의 원문에 없는 모델 버전명·수치 → 재생성 (cycle 1650 — cycle 1649 archive 사례)
          const claims = findUnsourcedClaims(p, sourceText);
          if (claims.length > 0) return `제목·설명에 원문에 없는 버전명/수치: ${claims.join(", ")} — 빼거나 원문 표기로`;
          return true;
        },
      }),
    autoFixers: [
      // "2026년 현재," 류 연도 고정 상투어 → "최근" (cycle 1648 — 프롬프트 지시만으론 신규 12.5% 재발)
      (payload) => {
        const { fixed, count } = stripYearAnchorCliche(payload.body);
        if (count > 0) {
          payload.body = fixed;
          console.log(`   🔧 연도 고정 상투어 ${count}건 정리`);
        }
        return { autoFixed: count > 0, issues: [] };
      },
      // 중첩 헤딩 autoFix — `### ## 트레이드오프` / `**## ...**` (prompt 리터럴 감싸기, cycle 1632 실측 19건)
      (payload) => {
        const { fixed, count } = normalizeNestedHeadings(payload.body);
        if (count > 0) {
          payload.body = fixed;
          console.log(`   🔧 중첩 헤딩 ${count}건 정규화`);
        }
        return { autoFixed: count > 0, issues: [] };
      },
      // f-string 의 {name} 이 (name) 으로 바뀐 것 복구 (cycle 1765 — 오류를 알려 줘도 3회 연속 반복)
      (payload) => {
        const { fixed, count } = restoreFStringPlaceholders(payload.body);
        if (count > 0) {
          payload.body = fixed;
          console.log(`   🔧 f-string 중괄호 ${count}건 복구`);
        }
        return { autoFixed: count > 0, issues: [] };
      },
      // 본문의 백틱 글 언급 (`agents/foo`) → 위키 링크 (cycle 1831 — 활성 79편 268건이 눌리지 않는 코드 글씨였음)
      (payload) => {
        const { text, replaced } = linkSlugMentions(payload.body, `${category}/${payload.slug}`, mentionIndex);
        if (replaced > 0) {
          payload.body = text;
          console.log(`   🔧 백틱 글 언급 ${replaced}건 링크로 교체`);
        }
        return { autoFixed: replaced > 0, issues: [] };
      },
      // Mermaid 블록 autoFix — validate-content.mjs 의 체크를 생성 루프에 당김
      // (mermaid subgraph 공백 2건이 CI 에서만 잡혀 수동 수정 필요했던 드리프트 차단)
      (payload) => {
        const { body, autoFixed, issues } = applyMermaidAutoFix(payload.body);
        payload.body = body;
        if (autoFixed) console.log(`   🔧 Mermaid 자동 수정 적용`);
        return { autoFixed, issues };
      },
    ],
    validators: [
      async (payload) => {
        const issues = [];
        const v = await validateMdxContent(payload.body);
        if (!v.valid) issues.push(`MDX 컴파일 에러: ${v.compileError}`);
        for (const w of v.jsxWarnings) {
          issues.push(`Line ~${w.line}: ${w.message}`);
        }
        for (const { code } of extractFencedBlocks(payload.body).filter((b) => b.lang === "mermaid")) {
          const err = await parseMermaid(code + "\n");
          if (err) issues.push(`Mermaid 구문 에러 (블록 ${err.line}번째 줄): ${err.message}`);
        }
        // 코드 예제 문법 — 활성 글 42건이 깨진 채 통과했음 (cycle 1750)
        for (const e of (await findCodeSyntaxErrors([payload.body]))[0]) {
          issues.push(`${e.lang} 코드 블록 문법 에러 (${e.line}행): ${e.message}`);
        }
        // 종료된 모델 ID — 문법은 맞지만 호출하면 404 (cycle 1752: 활성 글 59개)
        for (const e of findRetiredModelUsage(payload.body, { includeRetiring: true })) {
          issues.push(`코드 예제 ${e.line}행: ${e.message}`);
        }
        // 지어낸 패키지 이름 — 문법은 맞지만 설치하면 404 이고, 나중에 남이 그 이름을 등록할 수 있다 (cycle 1783)
        const pkgs = await findMissingPackages(payload.body);
        for (const p of pkgs.missing) {
          issues.push(`예제의 패키지 ${p.name} 이 ${p.registry} 에 없음 — 실제 이름을 모르면 그 패키지를 쓰지 않는 예제로`);
        }
        if (pkgs.unknown.length > 0) {
          console.warn(`   ⚠️ 패키지 존재 확인 실패 (레지스트리 응답 이상): ${pkgs.unknown.map((p) => p.name).join(", ")}`);
        }
        for (const line of findAssumedImports(payload.body)) {
          issues.push(`지어낸 패키지를 import 하는 예제: ${line} — 실제 API 를 모르면 그 제품을 쓰지 않는 예제로`);
        }
        // 실행 결과 — 문법은 맞는데 주제의 동작이 안 일어나는 예제가 curate 에서 3회 발견됨 (cycle 1810: 1804·1808·1809)
        const run = findOutputMismatches(payload.body);
        for (const m of run.mismatches) {
          issues.push(`python 예제 (${m.line}행): ${m.message} — 출력 블록이 아니라 코드를 본문이 설명하는 동작대로 고쳐라`);
        }
        for (const u of findUnverifiableOutputs(run)) {
          issues.push(`python 예제 (${u.line}행) 가 ${u.module} 를 써서 실행 대조를 못 하는데 \`\`\`text 출력 블록이 붙어 있음 — 검증 안 된 출력은 지워라 (출력을 보여야 하면 파일·프로세스·네트워크를 안 쓰는 표준 라이브러리 예제로)`);
        }
        // js/ts 등은 실행 대조를 안 하므로 출력 블록은 전부 추측이다 (cycle 1916 — 생성 글 4편 모두 지어낸 출력)
        for (const u of findUncheckedLanguageOutputs(payload.body)) {
          issues.push(`${u.lang} 예제 (${u.line}행) 뒤에 \`\`\`text 출력 블록이 붙어 있음 — python 외 언어는 실행 대조를 안 해 검증 안 된 출력이다. 지워라 (출력을 보여야 하면 표준 라이브러리만 쓰는 python 예제로)`);
        }
        for (const line of run.unpaired) {
          issues.push(`python 예제 (${line}행) 가 무언가를 출력하는데 바로 뒤 \`\`\`text 출력 블록이 없음 — 실행 출력을 붙여라`);
        }
        if (!payload.body.includes("## ")) issues.push("## 헤딩 누락");
        // includes("## ") 는 개행 전부 사라진 본문도 통과 → 별도 탐지 (cycle 1632: 6개월간 12건 누적)
        const collapsed = detectCollapsedBody(payload.body);
        if (collapsed) issues.push(collapsed);
        // 중도 잘림 — 열린 펜스 (cycle 1669: 활성 77건) + 헤딩/문장 중간으로 끝남 (cycle 1727: 활성 4건). MDX 컴파일은 통과함
        const truncated = detectTruncatedBody(payload.body);
        if (truncated) issues.push(truncated);
        if (!payload.body.includes("```")) issues.push("코드 블록 누락");
        if (payload.body.length < 500) issues.push(`본문 길이 부족 (${payload.body.length}자)`);
        return issues;
      },
    ],
  });
}

function buildFrontmatter({ payload, category, connections, source, sourceUrl }) {
  const today = new Date().toISOString().split("T")[0];
  const tags = [...new Set([...(payload.tags || []), category])];
  return {
    title: payload.title,
    category,
    date: today,
    tags,
    confidence: 1,
    connections,
    status: "draft",
    description: payload.description,
    type: "entry",
    source,
    // 외부 원문 링크 — 나중에 사실 확인할 근거 (cycle 1646: 출처 없는 scout entry 는 검증 불가였음)
    ...(sourceUrl ? { source_url: sourceUrl } : {}),
  };
}

/** 본문 중복 비교 대상 — lint checkSemanticDuplicates 의 활성 목록 + 통합된 보관 글 (duplicatePool 주석). */
function semanticDupPool() {
  return duplicatePool(loadMdxEntries(CONTENT_DIR)).filter(
    (e) => !e.slug.startsWith("journal/") && !e.slug.startsWith("reports/"),
  );
}

/** 걸린 글이 보관 글이면 통합된 활성 글까지 함께 보여준다 — 로그만 보고 어느 글과 겹쳤는지 알 수 있게. */
function describeDuplicate(slug, bySlug) {
  const target = resolveMergeTarget(slug, bySlug);
  return target ? `${slug} (→ ${target} 로 통합됨)` : slug;
}

// ─── 공용 entry 생성 흐름 (export) ────────────────────────────

/**
 * 외부 호출 가능 — scout 이 import 하여 사용.
 * @param {object} opts
 * @param {string} opts.topicText — 주제 요청 텍스트
 * @param {string} [opts.category] — 지정 없으면 inferCategoryFromText
 * @param {string} [opts.extraContext] — 스카우트: RSS 기사 링크/요약
 * @param {"scout"|"gap-pull"|"manual"} [opts.source="manual"]
 * @param {string} [opts.sourceUrl] — 외부 원문 링크 (scout 기사). frontmatter source_url 로 기록
 * @returns {Promise<{slug: string, path: string, evictions: Array}>}
 */
export async function generateCustomEntry({ topicText, category, extraContext, source = "manual", sourceUrl, skipRegen = false }) {
  if (!skipRegen) regenerateManifest();
  const manifest = loadManifest();
  // 파일명 충돌 검사는 archived 포함 전체, 연결 후보는 활성만 (cycle 1643 — archived 를 후보로 주면
  // 신규 entry 가 무덤에 연결되고, 공개 화면은 archived 를 빼므로 그 연결이 조용히 사라짐)
  const existingSlugs = manifest.entries.map((e) => e.slug);
  const connectionPool = activeSlugs(manifest.entries);
  const bySlug = new Map(manifest.entries.map((e) => [e.slug, e]));
  const cat = resolveEntryCategory(category, topicText);
  if (category && category !== cat) console.log(`   ⚠️  카테고리 "${category}" 는 지식 글 대상이 아님 → ${cat} 로 추론`);

  console.log(`\n🎓 생성: ${topicText}`);
  console.log(`   카테고리: ${CATEGORY_LABELS[cat] || cat}`);
  console.log(`   Source: ${source}`);

  const payload = await generateEntryPayload({
    topicText,
    category: cat,
    existingSlugs: connectionPool,
    extraContext,
  });

  // Connections validation — 활성 entry 에 있는 것만 유지
  const validConnections = validateConnections(payload.connections, connectionPool);
  if (validConnections.length === 0) {
    throw new Error(`connections validation 후 0개 남음. Gemini 제안: ${payload.connections.join(", ")}`);
  }
  console.log(`   Connections: ${payload.connections.length} → ${validConnections.length} (validated)`);

  // Slug: Gemini payload.slug 우선, 실패/충돌 시 fallback
  let topicSlug = normalizeSlug(payload.slug);
  // Category prefix 중복 방지 — Gemini 가 프롬프트 무시하고 slug 에 category 포함한 경우 strip.
  // 관찰된 오염: "harness-engineeringresponsible-vibe-coding-with-claude-harne" (붙어서 prefix, 60자 truncate 로 뒤 잘림)
  topicSlug = stripCategoryPrefix(topicSlug, cat);
  if (!topicSlug || topicSlug.length < 3) topicSlug = slugifyTitle(payload.title);

  // gap-pull 근사 중복 차단 (cycle 1635) — 갭 충전은 "없는 주제" 를 채우는 게 목적이므로
  // 기존 active entry 와 slug 의미 토큰이 겹치면 쓰지 않고 skip. 정확 충돌에 `-xxxx` 접미사를
  // 붙여 저장하던 경로가 중복 22건 (archived) 의 주 유입로였음. scout/manual 은 외부 기사·사용자
  // 지정이라 기존 동작 유지.
  if (source === "gap-pull") {
    const dup = findNearDuplicateSlug(`${cat}/${topicSlug}`, duplicatePool(manifest.entries).map((e) => e.slug));
    if (dup) {
      console.log(`⏭️  근사 중복 skip: ${cat}/${topicSlug} ≈ ${describeDuplicate(dup.slug, bySlug)} (score ${dup.score.toFixed(2)})`);
      return { skipped: true, slug: `${cat}/${topicSlug}`, duplicateOf: dup.slug };
    }
  }

  // Collision handling
  topicSlug = resolveCollisionSlug(topicSlug, cat, existingSlugs, (slug) =>
    fs.existsSync(path.join(CONTENT_DIR, `${slug}.mdx`)),
  );
  const newSlug = `${cat}/${topicSlug}`;

  const frontmatter = buildFrontmatter({
    payload,
    category: cat,
    connections: validConnections,
    source,
    sourceUrl,
  });

  // gap-pull 본문 중복 차단 (cycle 1719) — slug 는 다르지만 본문이 기존 entry 와 닮은 경우.
  // 기준은 lint Semantic Dup 과 같은 상수: lint 가 저장 뒤 대기열에 올릴 엔트리는 저장 전에 막는다.
  // 생성 호출 1회는 이미 썼지만, 통과시키면 curate 가 본문 비교·통합에 쓰는 비용이 더 크다
  // (직전 20 사이클 중 9회가 curate). 근거 수치는 findNearestSemantic 주석.
  if (source === "gap-pull") {
    const near = findNearestSemantic({ frontmatter, body: payload.body }, semanticDupPool());
    if (near && near.score >= SEMANTIC_MIN_SCORE) {
      console.log(`⏭️  본문 중복 skip: ${newSlug} ≈ ${describeDuplicate(near.slug, bySlug)} (score ${near.score.toFixed(2)} ≥ ${SEMANTIC_MIN_SCORE})`);
      return { skipped: true, slug: newSlug, duplicateOf: near.slug };
    }
  }

  const newEntry = {
    slug: newSlug,
    category: cat,
    topicSlug,
    frontmatter,
    body: payload.body,
  };

  const { newPath, updatedFiles, evictions } = persistNewEntryWithSync(newEntry);

  console.log(`✅ Written: ${path.relative(process.cwd(), newPath)}`);
  if (updatedFiles.length > 0) {
    console.log(`🔗 역방향 업데이트: ${updatedFiles.length} 파일`);
  }
  if (evictions.length > 0) {
    console.log(`✂️  cap ${MAX_CONNECTIONS} 축출: ${evictions.length}건`);
    for (const e of evictions) console.log(`   ${e.from} ✂ ${e.evicted}`);
  }

  appendGithubOutput({
    file_path: path.relative(process.cwd(), newPath),
    topic_title: payload.title,
    category: cat,
    source,
  });

  return { slug: newSlug, path: newPath, evictions };
}

// ─── suggest / auto (gap-pull) ────────────────────────────────

/**
 * coverage-analyzer 결과를 Gemini 에게 주고 구체 주제 count 개 제안 받음.
 * rejected 가 있으면 같은 실행에서 중복으로 버려진 주제의 대체 주제를 고르는 호출 (cycle 1908).
 */
export async function pickGapTopicsByGemini(coverage, entries = [], { count = 2, rejected = [] } = {}) {
  const catSummary = coverage.categories
    .map((c) => `- ${c.name} (${CATEGORY_LABELS[c.name] || c.name}): ${c.count} entries, 검색 활용률 ${c.hitRate === null ? "-" : Math.round(c.hitRate * 100) + "%"}, gapScore ${c.gapScore}, status=${c.status}`)
    .join("\n");

  const gapNames = coverage.gaps.slice(0, 5).map((g) => g.name);
  const topGaps = gapNames.join(", ");
  const existingTitles = formatExistingTitlesForPrompt(entries, coverage.categories.map((c) => c.name));

  const schema = {
    type: "array",
    items: {
      type: "object",
      properties: {
        category: { type: "string", enum: gapNames },
        topic_text: { type: "string", description: "구체적 엔트리 주제. '~하는 방법' 수준 구체성" },
        rationale: { type: "string", description: "왜 이 갭을 채워야 하는지 한 줄" },
      },
      required: ["category", "topic_text", "rationale"],
    },
    minItems: count,
    maxItems: count,
  };

  const rejectedList = formatRejectedTopics(rejected, new Map(entries.map((e) => [e.slug, e])));
  const rejectedSection = rejectedList
    ? `\n## 중복으로 버려진 주제 (이번 실행 + 지난 실행)\n${rejectedList}\n\n위 주제와 겹친 기존 글의 하위 주제 전체를 피하라. 같은 기술(예: 같은 런타임·같은 저장소)을 다른 말로 다시 고르지 말고, 기존 목록에 없는 다른 문제를 골라라.\n`
    : "";

  const prompt = `당신은 AI 엔지니어링 위키 큐레이터입니다. 아래 커버리지 분석을 보고, 갭을 가장 잘 채울 **구체적 엔트리 주제 ${count}개** 를 제안하세요.

## 카테고리 현황 (${coverage.categories.length}개)
${catSummary}

## Top gaps
${topGaps}

## 기준
- category 는 **Top gaps 중에서만** (gapScore = 엔트리 부족분 × 검색 수요. 이미 충분하거나 아무도 찾지 않는 카테고리는 채우지 않는다)
- gapScore 높은 카테고리 우선, Top gaps 가 2개 이상이면 두 제안은 서로 다른 카테고리
- 주제는 "~하는 방법", "~패턴", "~디자인" 수준 구체성 (추상적 "AI" 금지)
- ${CURRENT_YEAR}년 실무에서 바로 적용 가능한 것
- **아래 기존 entry 와 같은 주제 금지** — 어순·동의어만 바꾼 변주 ("협업 패턴" ↔ "협업 설계 전략") 도 중복이다. 기존 목록에 없는 하위 주제·관점을 골라라

## 기존 entry (카테고리별 최신순)
${existingTitles}
${rejectedSection}
반드시 ${count}개만 제안. category 는 Top gaps 중에서만.`;

  return await generateStructured({
    prompt,
    responseSchema: schema,
    validate: (p) => (Array.isArray(p) && p.length === count) ? true : `need ${count}`,
  });
}

async function suggest({ rejected = [] } = {}) {
  regenerateManifest();
  const manifest = loadManifest();
  const coverage = analyzeCoverage(manifest, { hitSlugs: loadHitSlugs() });

  console.log(`📊 현재: ${coverage.totalEntries} entries, target ${coverage.target}, balance ${coverage.balance} (${coverage.balanceLabel})`);
  console.log(`📉 Top gaps: ${coverage.gaps.slice(0, 3).map((g) => `${g.name}(${g.gapScore}, 수요 ${g.demand})`).join(", ")}\n`);

  // self-gating: 모든 카테고리가 target 이상이면 채울 빈칸이 없다 → 생성 안 함
  if (coverage.gaps.length === 0) {
    console.log("✋ 갭 없음 — 모든 카테고리가 target 이상. gap-pull 생성 skip");
    return [];
  }

  const topics = await pickGapTopicsByGemini(coverage, manifest.entries, { rejected });

  console.log("📚 추천 주제 2개:\n");
  topics.forEach((t, i) => {
    console.log(`  ${i + 1}. [${CATEGORY_LABELS[t.category]}] ${t.topic_text}`);
    console.log(`     이유: ${t.rationale}`);
  });

  const topicsOutput = {};
  topics.forEach((t, i) => {
    topicsOutput[`topic_${i + 1}_text`] = t.topic_text;
    topicsOutput[`topic_${i + 1}_category`] = t.category;
  });
  appendGithubOutput(topicsOutput);

  return topics;
}

/**
 * gap-pull 생성 라운드 — 중복 skip 한 자리는 대체 주제로 한 번만 다시 채운다 (cycle 1908).
 * 예전엔 skip 이 그날 몫을 그대로 버려 12-16~12-23 8회 실행에서 16자리 중 7자리가 비었다.
 * 대체 주제도 중복이면 거기서 멈춘다 (생성 호출 상한 = 처음 주제 수의 2배).
 * generate/pickReplacements 를 주입받아 Gemini·파일 없이 시험한다.
 * @param {{topics: object[], generate: (t: object, i: number, round: number) => Promise<object>, pickReplacements: (rejected: object[]) => Promise<object[]>, log?: Function}} opts
 */
export async function runGapPullRounds({ topics, generate, pickReplacements, log = console.log }) {
  const results = [];
  const skipped = [];
  let attempted = 0;
  const runRound = async (round, roundNo) => {
    const roundSkipped = [];
    for (const [i, t] of round.entries()) {
      attempted++;
      try {
        const r = await generate(t, i, roundNo);
        if (r.skipped) roundSkipped.push({ ...r, topicText: t.topic_text });
        else results.push(r);
      } catch (err) {
        console.error(`❌ 생성 실패 [${t.category}] ${t.topic_text}: ${err.message}`);
        // E6: 실패 시 Issue 자동 생성은 workflow 레벨에서 처리. 여기서는 log + continue.
      }
    }
    skipped.push(...roundSkipped);
    return roundSkipped;
  };

  const firstSkipped = await runRound(topics, 0);
  if (firstSkipped.length > 0) {
    try {
      const replacements = await pickReplacements(firstSkipped);
      if (replacements.length > 0) {
        log(`\n🔁 중복 skip ${firstSkipped.length}건 대체 주제:`);
        replacements.forEach((t) => log(`  - [${CATEGORY_LABELS[t.category] || t.category}] ${t.topic_text}`));
        await runRound(replacements.slice(0, firstSkipped.length), 1);
      }
    } catch (err) {
      // 대체 주제는 덤이다. 고르기가 실패해도 첫 라운드 결과로 끝낸다
      log(`::warning::대체 주제 선정 실패 — ${err.message}`);
    }
  }
  return { results, skipped, attempted, failed: attempted - results.length - skipped.length };
}

async function auto() {
  // 지난 실행에서 버려진 주제 — 막은 글이 아직 있는 것만 (cycle 1919, lib/gap-pull-rejections.mjs)
  const existing = new Set(loadMdxEntries(CONTENT_DIR).map((e) => e.slug));
  const pastRejected = pruneRejections(loadRejections(GAP_REJECTED_PATH), existing);
  if (pastRejected.length > 0) console.log(`🧠 지난 실행에서 중복으로 버려진 주제 ${pastRejected.length}건을 추천 프롬프트에 넣음`);
  const topics = await suggest({ rejected: pastRejected });
  console.log("\n🚀 auto 모드 — 2개 주제 자동 생성 시작\n");
  const { results, skipped, attempted, failed } = await runGapPullRounds({
    topics,
    generate: (t, i, round) => generateCustomEntry({
      topicText: t.topic_text,
      category: t.category,
      extraContext: `갭 분석: ${t.rationale}`,
      source: "gap-pull",
      skipRegen: round === 0 && i === 0,
    }),
    pickReplacements: async (rejected) => {
      const manifest = loadManifest();
      const coverage = analyzeCoverage(manifest, { hitSlugs: loadHitSlugs() });
      if (coverage.gaps.length === 0) return [];
      return pickGapTopicsByGemini(coverage, manifest.entries, { count: rejected.length, rejected: [...rejected, ...pastRejected] });
    },
  });

  const today = new Date().toISOString().slice(0, 10);
  const nextRejected = mergeRejections(pastRejected, skipped, today);
  if (JSON.stringify(nextRejected) !== JSON.stringify(loadRejections(GAP_REJECTED_PATH))) {
    saveRejections(GAP_REJECTED_PATH, nextRejected);
  }

  console.log(`\n✅ auto 완료: ${results.length}/${attempted} 생성, ${skipped.length} 중복 skip`);
  appendGithubOutput({
    entries_created: results.length,
    topics_targeted: attempted,
    skipped_duplicates: skipped.length,
    failed_count: failed,
  });

  // 부분/전체 실패 모두 exit 1 → workflow step outcome=failure → E6 Partial failure Issue 트리거.
  // 중복 skip 은 의도된 차단이라 실패로 세지 않음.
  if (failed > 0) {
    process.exit(1);
  }
}

async function generateBySlug(slug) {
  // 수동 픽 — source="manual"
  const parts = slug.split("/");
  const category = parts[0];
  const topicSlug = parts.slice(1).join("/");
  if (!KNOWLEDGE_CATEGORIES.includes(category)) {
    throw new Error(`Invalid category: ${category}. Must be one of: ${KNOWLEDGE_CATEGORIES.join(", ")}`);
  }
  // slug 의 topicSlug 를 topicText 로 사용 (대시 → 공백)
  const topicText = topicSlug.replace(/-/g, " ");
  return await generateCustomEntry({
    topicText,
    category,
    source: "manual",
  });
}

async function generateCustomCli(topicText) {
  return await generateCustomEntry({
    topicText,
    source: "manual",
  });
}

// ─── CLI ───────────────────────────────────────────────────────

const args = process.argv.slice(2);
const mode = args[0];

// Only run CLI if this file was executed directly (not imported by scout)
if (isMain(import.meta.url)) {
  const run = async () => {
    if (mode === "suggest" || !mode) await suggest();
    else if (mode === "auto") await auto();
    else if (mode === "generate") {
      const slug = args[1];
      if (!slug) { console.error("❌ Usage: generate <slug>"); process.exit(1); }
      await generateBySlug(slug);
    } else if (mode === "generate-custom") {
      const topic = args.slice(1).join(" ");
      if (!topic) { console.error("❌ Usage: generate-custom <topic text>"); process.exit(1); }
      await generateCustomCli(topic);
    } else {
      console.error(`❌ Unknown mode: ${mode}. Use suggest | auto | generate <slug> | generate-custom <topic>`);
      process.exit(1);
    }
  };
  run().catch((err) => { console.error("❌", err.message); process.exit(1); });
}
