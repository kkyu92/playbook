#!/usr/bin/env node
// 새 content entry 중 frontmatter `workers:` 가 없는 것만 Gemini 로 분류해 한 줄 삽입.
// 호출: node scripts/auto-workers-tag.mjs < added-entries.txt   (또는 인자로 파일 나열)
// 옵션: --dry-run (파일 수정 없이 결과만 출력)
// 출력: stdout 에 태깅된 파일 경로 (줄 단위) — 워크플로가 커밋 여부 판단에 사용.
// 실패해도 exit 0 이 아니라 1 — 워크플로 쪽 continue-on-error 로 알림 단계는 계속 진행.
import fs from "node:fs";
import path from "node:path";
import { generateStructured } from "./lib/gemini-client.mjs";
import {
  needsWorkersTag,
  sanitizeWorkers,
  insertWorkersLine,
  summarizeEntry,
  buildPrompt,
  RESPONSE_SCHEMA,
} from "./lib/workers-tag.mjs";
import { checkArgs } from "./lib/cli-args.mjs";

checkArgs({ flags: ["--dry-run"], positional: true, usage: "node scripts/auto-workers-tag.mjs [--dry-run] [파일.mdx ...]  (파일이 없으면 stdin 목록)" });

// 한 번 호출에 넣을 entry 수. 고정 상한이 아니라 chunk 크기 — 입력이 많으면 여러 번 호출.
const CHUNK = Number(process.env.WORKERS_TAG_CHUNK || 20);

const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const fileArgs = args.filter((a) => !a.startsWith("--"));
const files = (fileArgs.length ? fileArgs : fs.readFileSync(0, "utf-8").split("\n"))
  .map((s) => s.trim())
  .filter((f) => f && f.endsWith(".mdx") && fs.existsSync(f));

const cfg = JSON.parse(fs.readFileSync(path.join(process.cwd(), "workers.config.json"), "utf-8"));
const allowed = [...(cfg.registered || []), ...(cfg.special || [])];
const details = cfg.workers || {};

const targets = files.filter((f) => needsWorkersTag(fs.readFileSync(f, "utf-8")));
process.stderr.write(`🏷️ 입력 ${files.length}건 중 workers 미지정 ${targets.length}건\n`);
if (!targets.length) process.exit(0);

const tagged = [];
for (let i = 0; i < targets.length; i += CHUNK) {
  const chunk = targets.slice(i, i + CHUNK);
  const entries = chunk.map((f) => summarizeEntry(f, fs.readFileSync(f, "utf-8")));
  const result = await generateStructured({
    prompt: buildPrompt(entries, details),
    responseSchema: RESPONSE_SCHEMA,
    validate: (r) => (Array.isArray(r) ? true : "array 아님"),
  });
  const byPath = new Map(result.map((r) => [r.path, r.workers]));
  for (const f of chunk) {
    if (!byPath.has(f)) {
      process.stderr.write(`  ⚠️ 응답 누락 — ${f} (다음 실행 때 재시도)\n`);
      continue;
    }
    const workers = sanitizeWorkers(byPath.get(f), allowed);
    process.stderr.write(`  ${f} → [${workers.join(", ")}]\n`);
    if (!dryRun) fs.writeFileSync(f, insertWorkersLine(fs.readFileSync(f, "utf-8"), workers));
    tagged.push(f);
  }
}
process.stdout.write(tagged.join("\n") + (tagged.length ? "\n" : ""));
