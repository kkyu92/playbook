#!/usr/bin/env node
// raw-sources auto-archive — entry 변환 완료된 raw 를 _archive/ 로 이동
//
// 사용법:
//   node scripts/raw-archive.mjs --dry-run   (변경 없이 list)
//   node scripts/raw-archive.mjs             (실제 mv)

import fs from "fs";
import path from "path";
import matter from "gray-matter";
import { findMdxFiles } from "./lib/fs-helpers.mjs";
import { checkArgs } from "./lib/cli-args.mjs";
import { findStaleRawSources, relinkRawSource } from "./lib/raw-source.mjs";

checkArgs({ flags: ["--dry-run"], usage: "node scripts/raw-archive.mjs [--dry-run]  (인자가 없으면 raw-sources/ 파일을 바로 이동)" });

const RAW_DIR = path.join(process.cwd(), "raw-sources");
const ARCHIVE_DIR = path.join(RAW_DIR, "_archive");
const CONTENT_DIR = path.join(process.cwd(), "content");
const DRY_RUN = process.argv.includes("--dry-run");

function listRawFiles() {
  if (!fs.existsSync(RAW_DIR)) return [];
  return fs
    .readdirSync(RAW_DIR)
    .filter((f) => f.endsWith(".md") && !f.startsWith("_"))
    .map((f) => path.join(RAW_DIR, f));
}

function loadEntries() {
  // raw_source 가 있는 content/**/*.mdx — { slug(=파일 경로), frontmatter }
  const entries = [];
  for (const p of findMdxFiles(CONTENT_DIR)) {
    try {
      const fm = matter(fs.readFileSync(p, "utf-8")).data;
      if (typeof fm.raw_source === "string") entries.push({ slug: p, frontmatter: fm });
    } catch (err) {
      console.warn(`⚠️ raw-archive: MDX parse failed at ${p}: ${err.message?.slice(0, 200)}`);
    }
  }
  return entries;
}

// 원본을 옮긴 뒤 글의 raw_source 를 실제 위치로 맞춘다. 전에 옮기고 안 고친 글도 여기서 같이 고쳐진다 (cycle 1818).
function relinkStale(entries) {
  const stale = findStaleRawSources(entries);
  if (stale.length === 0) return 0;
  console.log(`🔗 raw_source 경로 수정${DRY_RUN ? " 후보" : ""}: ${stale.length}건`);
  for (const { slug, raw, actual } of stale) {
    console.log(`  - ${path.relative(process.cwd(), slug)}: ${raw} → ${actual}`);
    if (DRY_RUN) continue;
    const next = relinkRawSource(fs.readFileSync(slug, "utf-8"), actual);
    if (next === null) throw new Error(`raw_source 줄을 못 찾음: ${slug}`);
    fs.writeFileSync(slug, next);
  }
  return stale.length;
}

function isSelfPolicy(rawPath) {
  // self-policy raw = audit-only (entry 변환 안 함). frontmatter type 체크
  try {
    const fm = matter(fs.readFileSync(rawPath, "utf-8")).data;
    return fm.subtype === "self-policy" || fm.payload_type === "self-policy";
  } catch (err) {
    console.warn(`⚠️ raw-archive: self-policy frontmatter parse failed at ${rawPath}: ${err.message?.slice(0, 200)}`);
    return false;
  }
}

function main() {
  const rawFiles = listRawFiles();
  const entries = loadEntries();
  // 루트(raw-sources/<이름>)를 가리키는 글만 센다. 이름만 비교하면 _archive/ 의 같은 이름 raw 를 가리키는 글 때문에
  // 아직 처리 안 된 새 raw 가 "변환 완료" 로 보여 지워졌다 (cycle 1987).
  const entryRefs = new Set(
    entries
      .map((e) => path.posix.normalize(e.frontmatter.raw_source.trim().replace(/^\.\//, "")))
      .filter((r) => path.posix.dirname(r) === "raw-sources")
      .map((r) => path.posix.basename(r))
  );

  const toArchive = [];
  for (const rawPath of rawFiles) {
    const base = path.basename(rawPath);
    if (entryRefs.has(base) || isSelfPolicy(rawPath)) {
      toArchive.push(rawPath);
    }
  }

  if (toArchive.length === 0) {
    console.log("✓ 처리할 raw 없음 (모두 active)");
    relinkStale(entries);
    return;
  }

  console.log(`📦 archive 후보: ${toArchive.length}건 / 전체 active ${rawFiles.length}`);
  console.log(
    `   archive 비율 (after): ${((entryRefs.size + toArchive.length) / (rawFiles.length + entryRefs.size) * 100).toFixed(1)}%`
  );

  if (DRY_RUN) {
    console.log("\n[dry-run] 변경 없음. 후보 list:");
    for (const p of toArchive.slice(0, 10)) {
      console.log(`  - ${path.basename(p)}`);
    }
    if (toArchive.length > 10) console.log(`  ... +${toArchive.length - 10} more`);
    relinkStale(entries);
    return;
  }

  if (!fs.existsSync(ARCHIVE_DIR)) fs.mkdirSync(ARCHIVE_DIR, { recursive: true });

  let archived = 0;
  for (const src of toArchive) {
    const dest = path.join(ARCHIVE_DIR, path.basename(src));
    if (fs.existsSync(dest)) {
      // 내용까지 같을 때만 중복으로 보고 src 삭제 (idempotent). 다르면 raw 는 불변이라 어느 쪽도 지우지 않는다 (cycle 1987)
      if (!fs.readFileSync(src).equals(fs.readFileSync(dest))) {
        console.log(`::warning::raw-archive: ${path.basename(src)} 가 _archive/ 의 같은 이름 파일과 내용이 달라 옮기지 않음 — 이름을 바꿔 다시 저장`);
        continue;
      }
      fs.unlinkSync(src);
    } else {
      fs.renameSync(src, dest);
    }
    archived += 1;
  }
  console.log(`✅ archive 완료: ${archived}건 → ${path.relative(process.cwd(), ARCHIVE_DIR)}/`);
  relinkStale(entries);
}

main();
