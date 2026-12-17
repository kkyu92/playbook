#!/usr/bin/env node
/**
 * auto-connections — 새 글의 connections 에 관련 글을 추가 (기존 값과 합집합)
 *
 * 사용: node scripts/auto-connections.mjs <content/category/name.mdx> [topK=8]
 *
 * 대상 글만 고친다. 상대 글에 역방향으로 쓰지 않는 이유: 위키 화면이 들어오는 연결을 직접 계산하고,
 * 기존 글을 건드리는 자동 PR 은 밀리면 서로 충돌한다 (cycle 1626, 41건).
 *
 * 실패하면 exit 1 — 호출하는 쪽이 경고로 바꾼다. 예전에는 할 일을 못 해도 exit 0 이라
 * auto-ingest 에서 한 번도 동작하지 않은 것이 드러나지 않았다 (cycle 1754).
 */

import fs from "fs";
import path from "path";
import matter from "gray-matter";
import { collectChunks } from "./lib/content-chunks.mjs";
import { replaceConnectionsLine } from "./lib/archived-links.mjs";
import { connectionQuery, pickConnections } from "./lib/pick-connections.mjs";

const fail = (msg) => {
  console.error(`❌ auto-connections: ${msg}`);
  process.exit(1);
};

const file = process.argv[2];
const topK = parseInt(process.argv[3] || "8", 10);
if (!file || !fs.existsSync(file)) fail("사용법: node scripts/auto-connections.mjs <mdx 파일> [topK=8]");

const raw = fs.readFileSync(file, "utf-8");
const { data } = matter(raw);
if (!connectionQuery(data.title)) fail(`title 없음 (${file})`);

const selfSlug = path.relative(path.resolve("content"), path.resolve(file))
  .replace(/\.mdx$/, "").split(path.sep).join("/");
const existing = data.connections ?? [];
const added = pickConnections({ title: data.title, selfSlug, chunks: collectChunks().chunks, existing, topK });

if (added.length === 0) {
  console.log("🔗 auto-connections: 추가할 관련 글 없음 — 기존 connections 유지");
  process.exit(0);
}

const updated = replaceConnectionsLine(raw, [...existing, ...added.map((a) => a.slug)]);
if (updated === null) fail(`connections 줄을 고칠 수 없는 형식 (${file})`);
fs.writeFileSync(file, updated);
console.log(`🔗 auto-connections: ${added.length}건 추가`);
for (const a of added) console.log(`   ${a.coverage.toFixed(2)} ${a.slug}`);
