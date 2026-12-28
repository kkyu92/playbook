#!/usr/bin/env node
/**
 * MDX 콘텐츠 검증 스크립트
 * - frontmatter YAML 파싱 가능 여부 (필드 타입·필수값 검사는 generate-content-manifest.mjs 가 한다)
 * - Mermaid 다이어그램 syntax 검증
 * - 일반적인 Mermaid 파서 에러 패턴 탐지 + 실제 Mermaid 파서 통과 여부
 *
 * Usage: node scripts/validate-content.mjs
 */

import fs from "fs";
import path from "path";
import matter from "gray-matter";
import { compile } from "@mdx-js/mdx";
import remarkGfm from "remark-gfm";
import { applyMermaidAutoFix, fixAndValidateMermaid } from "./lib/mermaid-fix.mjs";
import { parseMermaid } from "./lib/mermaid-parse.mjs";
import { detectJsxTraps } from "./lib/mdx-validate.mjs";
import { findMdxFiles } from "./lib/fs-helpers.mjs";
import { extractFencedBlocks } from "./lib/md-fences.mjs";
import { isArchivedStatus } from "./lib/entry-status.mjs";

const CONTENT_DIR = path.join(process.cwd(), "content");

// ``` 정규식은 ~~~mermaid (화면엔 그려짐) 를 놓치고 ~~~ 안의 ```mermaid 예시를 검사했다 (cycle 1932)
function extractMermaidBlocks(content) {
  return extractFencedBlocks(content)
    .filter((b) => b.lang === "mermaid")
    .map((b) => ({ code: b.code + "\n", startLine: b.line }));
}

async function main() {
  const files = findMdxFiles(CONTENT_DIR);
  let totalErrors = 0;
  let mermaidFiles = 0;
  let totalBlocks = 0;
  let mdxErrors = 0;
  let archivedMermaidWarnings = 0;

  console.log(`🔍 Validating ${files.length} MDX files...\n`);

  for (const file of files) {
    const rel = path.relative(process.cwd(), file);
    let raw = fs.readFileSync(file, "utf-8");

    // 0. Quiz 필드명 자동 교정: options → choices (다른 세션 AI 생성물 호환)
    // cycle 1936: 블록 형식(`options:` 뒤 줄바꿈)만 고쳐 한 줄 형식 `options: [x, y]` 가 빠졌다 → 둘 다
    if (/^    options:(?= |$)/m.test(raw) && raw.includes("quiz:")) {
      const fixed = raw.replace(/^    options:(?= |$)/gm, "    choices:");
      if (fixed !== raw) {
        fs.writeFileSync(file, fixed, "utf-8");
        raw = fixed;
        console.log(`   🔧 ${rel}: quiz options → choices 자동 교정`);
      }
    }

    // cycle 1881: frontmatter YAML 이 깨진 파일 하나가 전체 검증을 파일 이름 없이 멈췄다. 그 파일만 실패로 센다.
    let content, data;
    try {
      ({ content, data } = matter(raw));
    } catch (err) {
      console.error(`❌ ${rel} (frontmatter YAML 에러)`);
      console.error(`   ${err.reason ?? err.message}${err.mark ? ` (line ${err.mark.line + 1})` : ""}\n`);
      mdxErrors++;
      totalErrors++;
      continue;
    }

    // 1. MDX JSX 함정 사전 탐지 (컴파일 전 경고)
    const jsxWarnings = detectJsxTraps(content);
    if (jsxWarnings.length > 0) {
      for (const w of jsxWarnings) {
        console.warn(`⚠️  ${rel} Line ~${w.line}: ${w.message}`);
      }
    }

    // 2. MDX 컴파일 검증 (모든 파일)
    try {
      await compile(content, { remarkPlugins: [remarkGfm] });
    } catch (err) {
      console.error(`❌ ${rel} (MDX 컴파일 에러)`);
      console.error(`   ${err.message}`);
      if (jsxWarnings.length > 0) {
        console.error(`   💡 위 JSX 함정 경고가 원인일 수 있음`);
      }
      console.error("");
      mdxErrors++;
      totalErrors++;
      continue;
    }

    // 2. Mermaid 블록 검증 + 자동 수정
    const blocks = extractMermaidBlocks(content);
    if (blocks.length === 0) continue;

    mermaidFiles++;
    const fileErrors = [];
    let mermaidFixed = false;

    for (const block of blocks) {
      totalBlocks++;
      const { fixed, errors } = fixAndValidateMermaid(block.code, rel);

      for (const err of errors) {
        fileErrors.push({
          line: block.startLine + err.line,
          message: err.message,
        });
      }

      // 정규식이 모르는 형태까지 — 화면이 쓰는 파서로 최종 확인 (정규식이 이미 잡았으면 중복 보고 안 함)
      const parseError = errors.length === 0 ? await parseMermaid(fixed) : null;
      if (parseError) {
        fileErrors.push({ line: block.startLine + parseError.line, message: parseError.message });
      }
    }

    // 자동 수정된 경우 파일 저장. 위 parseMermaid 는 고친 코드로 판정하므로 되쓰기가 빠지면
    // 화면엔 깨진 채로 "정상" 이 된다 — 블록 위치는 펜스 파서로 (cycle 1992: indexOf("```mermaid\n") 는
    // ~~~·메타 표기·인용/목록 안 블록을 못 찾아 조용히 건너뜀). frontmatter 는 그대로 두고 본문만 바꾼다.
    const fm = raw.slice(0, raw.length - content.length);
    const rewritten = raw.endsWith(content) ? applyMermaidAutoFix(content) : null;
    if (rewritten?.autoFixed) {
      raw = fm + rewritten.body;
      mermaidFixed = true;
    } else if (!rewritten && blocks.some((b) => fixAndValidateMermaid(b.code, rel).autoFixed)) {
      fileErrors.push({ line: 1, message: "Mermaid 자동 수정 대상이지만 본문 위치를 못 찾아 파일에 쓰지 못함" });
    }
    if (mermaidFixed) {
      fs.writeFileSync(file, raw, "utf-8");
      console.log(`   🔧 ${rel}: Mermaid 자동 수정`);
    }

    // archived 글은 목록·검색에서 빠지고 색인 제외라 빌드를 막지 않고 경고만 (cycle 1932:
    // ~~~ 포함 펜스 추출로 바꾸자 본문이 잘려 Mermaid 펜스가 안 닫힌 archived 글 24개가 드러남 — 활성 글은 0)
    if (fileErrors.length > 0 && isArchivedStatus(data?.status)) {
      console.warn(`⚠️  ${rel} (Mermaid, archived — 경고만)`);
      for (const err of fileErrors) console.warn(`   Line ~${err.line}: ${err.message}`);
      archivedMermaidWarnings += fileErrors.length;
    } else if (fileErrors.length > 0) {
      console.error(`❌ ${rel} (Mermaid)`);
      for (const err of fileErrors) {
        console.error(`   Line ~${err.line}: ${err.message}`);
      }
      console.error("");
      totalErrors += fileErrors.length;
    }
  }

  console.log(`📊 결과: ${files.length}개 MDX 파일 컴파일 검증, ${mermaidFiles}개 파일에서 ${totalBlocks}개 Mermaid 블록 검증`);
  if (totalErrors > 0) {
    console.error(`❌ ${mdxErrors}개 MDX 에러, ${totalErrors - mdxErrors}개 Mermaid 에러`);
    process.exit(1);
  }
  if (archivedMermaidWarnings > 0) console.warn(`⚠️  archived 글 Mermaid 에러 ${archivedMermaidWarnings}개 (빌드 통과, 경고만)`);
  console.log("✅ 모든 MDX + Mermaid 블록 정상");
}

main().catch((err) => {
  console.error("Validation failed:", err);
  process.exit(1);
});
