/**
 * content/ + docs/solutions/ + docs/retros/ 를 H2 단위 청크로 수집.
 * embed-content.mjs (임베딩 인덱스) 와 keyword-search.mjs (BM25 fallback) 가 공유 —
 * 두 검색 경로가 같은 청크 단위·slug 규칙을 쓰도록 단일 소스로 유지.
 */
import fs from "fs";
import path from "path";
import matter from "gray-matter";
import { findFilesByExt } from "./fs-helpers.mjs";
import { isArchivedStatus } from "./entry-status.mjs";

// Phase 2 (Journal 025의 발견): docs/solutions, docs/retros 도 인덱싱.
// "에러 메시지 → 과거 솔루션" JIT 검색의 핵심 high-value 자산.
// Phase 1 v0는 content/ 만 보고 가장 가치 있는 자산을 누락했었음.
export const SOURCES = [
  { dir: "content", source_type: "entry", slug_prefix: "", ext: ".mdx" },
  { dir: "docs/solutions", source_type: "solution", slug_prefix: "solutions", ext: ".md" },
  { dir: "docs/retros", source_type: "retro", slug_prefix: "retros", ext: ".md" },
];

const MIN_CHUNK_LEN = 200;
const MAX_CHUNK_LEN = 2000;

export function chunkByH2(content) {
  const lines = content.split("\n");
  const chunks = [];
  let current = { h2: null, body: [] };

  for (const line of lines) {
    if (/^## /.test(line)) {
      // 이전 청크 확정
      if (current.body.length > 0 || current.h2) {
        chunks.push({
          h2: current.h2,
          text: current.body.join("\n").trim(),
        });
      }
      current = { h2: line.replace(/^##\s+/, "").trim(), body: [] };
    } else {
      current.body.push(line);
    }
  }
  if (current.body.length > 0 || current.h2) {
    chunks.push({
      h2: current.h2,
      text: current.body.join("\n").trim(),
    });
  }

  // 짧은 청크는 다음 청크와 합치기
  const merged = [];
  let buffer = null;
  for (const chunk of chunks) {
    if (!buffer) {
      buffer = chunk;
      continue;
    }
    if (buffer.text.length < MIN_CHUNK_LEN) {
      buffer = {
        h2: buffer.h2 || chunk.h2,
        text: buffer.text + "\n\n" + (chunk.h2 ? `## ${chunk.h2}\n` : "") + chunk.text,
      };
    } else {
      merged.push(buffer);
      buffer = chunk;
    }
  }
  if (buffer) merged.push(buffer);

  // 너무 긴 청크는 잘라내기 (단순 cut, 향후 재청킹 검토)
  const final = [];
  for (const chunk of merged) {
    if (chunk.text.length <= MAX_CHUNK_LEN) {
      final.push(chunk);
    } else {
      // 단순 분할 — 향후 토큰 기반으로 개선
      let remaining = chunk.text;
      let part = 0;
      while (remaining.length > 0) {
        final.push({
          h2: chunk.h2 + (part > 0 ? ` (cont. ${part})` : ""),
          text: remaining.slice(0, MAX_CHUNK_LEN),
        });
        remaining = remaining.slice(MAX_CHUNK_LEN);
        part++;
      }
    }
  }

  return final.filter((c) => c.text.length >= 50); // 너무 짧은 잔여물 제거
}

// frontmatter title 이 없는 글 (docs/solutions 대부분·docs/retros 전부) 의 제목 = 본문 첫 H1.
// 예전엔 파일명 ("2026-12-17-monthly-workflow-failed-unnoticed-issue-body-limit") 으로 떨어져, 제목에
// 가중치를 주는 키워드 검색과 제목을 본문 앞에 붙이는 임베딩 양쪽이 한국어 제목을 못 봤다 — 솔루션 59 중 46,
// 회고 71 전부 (cycle 1899 실측). 앞의 "[카테고리]" 표기는 category 필드와 겹쳐 뺀다.
export function deriveTitle(data, content, basename) {
  if (typeof data.title === "string" && data.title.trim()) return data.title;
  const h1 = content.match(/^#[ \t]+(.+?)[ \t]*#*[ \t]*$/m);
  if (!h1) return basename;
  const title = h1[1].replace(/^\[[^\]]*\]\s*/, "").trim();
  return title || basename;
}

function deriveSlug(source, parts, basename) {
  if (source.source_type === "entry") {
    const category = parts[1];
    return { category, slug: `${category}/${basename}` };
  }
  if (source.source_type === "solution") {
    const category = parts[2] || "uncategorized";
    return { category, slug: `${source.slug_prefix}/${category}/${basename}` };
  }
  return { category: "retro", slug: `${source.slug_prefix}/${basename}` };
}

/**
 * @param {string} [root=process.cwd()]
 * @returns {{ chunks: Array<object>, sourceCounts: Record<string, number> }}
 */
export function collectChunks(root = process.cwd()) {
  const allChunks = [];
  const sourceCounts = {};
  for (const source of SOURCES) {
    const sourceDir = path.join(root, source.dir);
    const files = findFilesByExt(sourceDir, source.ext);
    sourceCounts[source.source_type] = files.length;

    for (const file of files) {
      const rel = path.relative(root, file);
      const raw = fs.readFileSync(file, "utf-8");
      const { data, content } = matter(raw);

      // archived 엔트리는 JIT 검색 대상에서 제외 (중복/통합 산물이 검색 결과를 오염시키는 것 방지)
      if (isArchivedStatus(data.status)) continue;

      const parts = rel.split(path.sep);
      const basename = parts[parts.length - 1].slice(0, -source.ext.length);
      const { category, slug } = deriveSlug(source, parts, basename);

      const title = deriveTitle(data, content, basename);
      const chunks = chunkByH2(content);
      for (let i = 0; i < chunks.length; i++) {
        const chunk = chunks[i];
        allChunks.push({
          source: source.source_type,
          slug,
          category,
          title,
          tags: data.tags || [],
          date: data.date || null,
          confidence: data.confidence ?? null,
          h2_title: chunk.h2 || "(intro)",
          chunk_index: i,
          chunk_text: chunk.text,
        });
      }
    }
  }
  return { chunks: allChunks, sourceCounts };
}
