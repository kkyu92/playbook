#!/usr/bin/env node
// 임베딩 인덱서: content/**/*.mdx + docs/solutions/** + docs/retros/**
// → H2 단위 청킹 → Xenova/multilingual-e5-small (100% 로컬, benchmark-models.mjs 검증) → public/embeddings.json
// 사용: node scripts/embed-content.mjs

import fs from "fs";
import path from "path";
import { SOURCES, collectChunks } from "./lib/content-chunks.mjs";
import { EMBEDDING_MODEL, PASSAGE_PREFIX, EMBEDDING_VERSION } from "./lib/embedding-config.mjs";

const OUTPUT_FILE = path.join(process.cwd(), "public", "embeddings.json");

// h2 제목을 텍스트에 포함 — 섹션 주제가 핵심 검색 시그널
// "passage: " prefix = E5 모델 명세 요건 (query prefix 와 짝)
function buildEmbeddingText(entryTitle, h2, text) {
  const parts = [];
  if (entryTitle) parts.push(`# ${entryTitle}`);
  if (h2) parts.push(`## ${h2}`);
  parts.push(text);
  return PASSAGE_PREFIX + parts.join("\n\n");
}

async function main() {
  console.log(`📦 Loading embedding model (${EMBEDDING_MODEL})...`);
  console.log("   첫 실행 시 ~120MB 다운로드 (이후 캐시)");

  const { pipeline } = await import("@xenova/transformers");
  const extractor = await pipeline("feature-extraction", EMBEDDING_MODEL);

  const { chunks: allChunks, sourceCounts } = collectChunks();
  const totalChunks = allChunks.length;
  for (const source of SOURCES) {
    console.log(`🔍 [${source.source_type}] ${sourceCounts[source.source_type]} ${source.ext} files in ${source.dir}/`);
  }

  const totalFiles = Object.values(sourceCounts).reduce((a, b) => a + b, 0);
  console.log(`\n🧮 ${totalChunks} chunks total from ${totalFiles} files (entry: ${sourceCounts.entry}, solution: ${sourceCounts.solution}, retro: ${sourceCounts.retro}). Embedding...`);

  const start = Date.now();
  for (let i = 0; i < allChunks.length; i++) {
    const meta = allChunks[i];
    const text = buildEmbeddingText(meta.title, meta.h2_title, meta.chunk_text);
    const output = await extractor(text, { pooling: "mean", normalize: true });
    meta.vector = Array.from(output.data);

    if ((i + 1) % 50 === 0 || i === allChunks.length - 1) {
      const pct = (((i + 1) / allChunks.length) * 100).toFixed(0);
      process.stdout.write(`\r   [${pct}%] ${i + 1}/${allChunks.length}`);
    }
  }
  const elapsed = ((Date.now() - start) / 1000).toFixed(1);
  console.log(`\n   완료 (${elapsed}s)`);

  const index = {
    model: EMBEDDING_MODEL,
    embedding_version: EMBEDDING_VERSION,
    dim: allChunks[0]?.vector?.length || 0,
    created_at: new Date().toISOString(),
    chunks: allChunks,
  };

  fs.mkdirSync(path.dirname(OUTPUT_FILE), { recursive: true });
  fs.writeFileSync(OUTPUT_FILE, JSON.stringify(index));

  const sizeKB = (fs.statSync(OUTPUT_FILE).size / 1024).toFixed(0);
  console.log(`\n✅ Index saved: public/embeddings.json (${sizeKB} KB, ${totalChunks} chunks, ${index.dim}d)`);
}

main().catch((err) => {
  console.error("❌ Embedding failed:", err);
  process.exit(1);
});
