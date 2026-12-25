#!/usr/bin/env node
/**
 * Backfill Bidirectional Migration (1회 실행).
 *
 * 목적:
 *   1. 기존 entries 의 connections 양방향 정규화 (A → B 면 B → A 도)
 *   2. source 필드 없는 entry 에 "manual" 명시 주입
 *   3. 이번 실행이 MAX_CONNECTIONS 15 를 넘긴 만큼만 가장 오래된 last_verified 기준 축출
 *      (원래부터 15 를 넘던 글은 그대로 둔다 — cycle 1921)
 *
 * 보관(archived) entry 는 건드리지 않는다 (cycle 1846):
 *   보관 글의 connections 는 활성 글을 가리킨 채 남아 있다. 이를 뒤집어 역방향을 채우면
 *   활성 → 보관 연결이 대량으로 되살아난다 (실측 1407개 — cycle 1643 재배선을 되돌림).
 *   그래서 역방향 추가·축출은 활성 entry 사이에서만 한다.
 * 역방향 링크는 상대 entry 에 자리(MAX_CONNECTIONS 미만)가 있을 때만 넣는다 (cycle 1846):
 *   예전에는 일단 넣고 cap 초과분을 last_verified 순으로 축출해, 사람이 고른 기존 연결
 *   227개가 새 역방향 링크에 밀려 지워졌다. 원래부터 cap 을 넘던 entry 도 이제는 깎지 않는다 (cycle 1921 —
 *   그 초과분은 사람이 합친 연결이고, 깎을 때 반대편 글의 연결까지 같이 지워졌다).
 *
 * 특성:
 *   - Idempotent: 2회 실행 = 1회 결과 동일
 *   - Dry-run 지원: --dry-run 시 변경 사항만 출력
 *   - gray-matter 로 frontmatter 파싱 (quiz 등 복합 필드 안전)
 *
 * 사용:
 *   node scripts/backfill-bidirectional.mjs           — apply
 *   node scripts/backfill-bidirectional.mjs --dry-run — preview
 */

import fs from "node:fs";
import path from "node:path";
import { stringifyPreservingOrder } from "./lib/bidirectional-sync.mjs";
import { planBackfill } from "./lib/backfill-plan.mjs";
import { loadMdxEntries } from "./lib/fs-helpers.mjs";
import { checkArgs } from "./lib/cli-args.mjs";
import { isArchived } from "./lib/entry-status.mjs";

checkArgs({ flags: ["--dry-run"], usage: "node scripts/backfill-bidirectional.mjs [--dry-run]  (인자가 없으면 content/ 를 바로 수정)" });

const CONTENT_DIR = path.join(process.cwd(), "content");

const DRY_RUN = process.argv.includes("--dry-run");

// ─── 2. 적용 ────────────────────────────────────────────────────

function run() {
  const entries = loadMdxEntries(CONTENT_DIR);
  console.log(`📦 로드: ${entries.length} entries (보관 ${entries.filter(isArchived).length}개는 제외)`);
  const { working, addedCount, evictions } = planBackfill(entries, console.log);
  console.log(`  🔗 역방향 링크 ${addedCount}개 추가`);
  if (evictions.length > 0) {
    console.log(`  ✂️  cap 초과 축출 ${evictions.length}건:`);
    for (const ev of evictions) console.log(`     ${ev.from} ✂ ${ev.evicted}`);
  }

  // 파일 업데이트 — 변경된 것만
  let writes = 0;
  for (const w of working) {
    if (w.archived) continue;
    const original = w.original;
    const beforeConn = Array.isArray(original.frontmatter.connections)
      ? original.frontmatter.connections
      : [];
    const afterConn = w.newConnections;
    const beforeSource = original.frontmatter.source;
    const afterSource = w.newSource;

    const connChanged =
      beforeConn.length !== afterConn.length ||
      beforeConn.some((s, i) => s !== afterConn[i]);
    const sourceChanged = beforeSource !== afterSource;

    if (!connChanged && !sourceChanged) continue;

    // gray-matter 로 rewrite — quiz 등 복합 필드 안전
    const newFrontmatter = {
      ...original.frontmatter,
      connections: afterConn,
      source: afterSource,
    };

    const newRaw = stringifyPreservingOrder(original.raw, newFrontmatter, original.body);

    if (DRY_RUN) {
      console.log(`  📝 [dry] would update: ${w.slug}`);
      if (connChanged)
        console.log(`     connections: ${beforeConn.length} → ${afterConn.length}`);
      if (sourceChanged)
        console.log(`     source: ${beforeSource || "(none)"} → ${afterSource}`);
    } else {
      fs.writeFileSync(original.path, newRaw);
      writes++;
    }
  }

  if (DRY_RUN) {
    console.log(`\n🧪 DRY RUN 완료 — 실제 변경 없음`);
  } else {
    console.log(`\n✅ ${writes}개 파일 업데이트 완료`);
  }
}

run();
