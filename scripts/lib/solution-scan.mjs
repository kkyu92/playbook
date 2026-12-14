/**
 * docs/solutions/ 스캔 공용 로직.
 *
 * - scan-promotions.mjs: 카테고리별 승격 후보 + compiled-truth 미반영
 * - lint-content.mjs: 매 사이클 lint 에 "Compiled Truth Drift" 노출
 *
 * compiled-truth 미반영 = 카테고리에 _compiled-truth.md 가 있는데 그 안에 파일명(확장자 제외)이
 * 한 번도 안 나오는 솔루션. 승격 완료 카테고리는 이후 솔루션이 쌓여도 승격 스캔이 다시 보지 않아
 * (cycle 1680 실측: ci-github-actions 3건, llm-generation 1건) 이 신호가 유일한 재검토 입구다.
 */

import fs from "fs";
import path from "path";

export const EXCLUDED_FILES = new Set(["_compiled-truth.md", "README.md"]);
const PROMOTED_MARKER = /\*\*코드 게이트 승격\*\*:\s*✅/;

export function isPromotedMarker(compiledTruth) {
  return typeof compiledTruth === "string" && PROMOTED_MARKER.test(compiledTruth);
}

/** compiled-truth 본문에 파일명(확장자 제외)이 안 나오는 솔루션 목록. compiled-truth 없으면 [] (작성 전 단계는 승격 스캔 몫). */
export function findUnreflected(solutionFiles, compiledTruth) {
  if (typeof compiledTruth !== "string") return [];
  return solutionFiles.filter((f) => !compiledTruth.includes(f.replace(/\.md$/, "")));
}

export function scanSolutionCategories(solutionsDir) {
  if (!fs.existsSync(solutionsDir)) return null;
  return fs.readdirSync(solutionsDir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => {
      const dirPath = path.join(solutionsDir, d.name);
      const files = fs.readdirSync(dirPath).filter((f) => f.endsWith(".md") && !EXCLUDED_FILES.has(f)).sort();
      let compiledTruth = null;
      try {
        compiledTruth = fs.readFileSync(path.join(dirPath, "_compiled-truth.md"), "utf-8");
      } catch {
        // 없음 — 아직 N<3 이거나 작성 전
      }
      return {
        name: d.name,
        count: files.length,
        files: files.map((f) => ({
          name: f,
          path: path.join(dirPath, f),
          date: f.match(/^(\d{4}-\d{2}-\d{2})/)?.[1] || "unknown",
        })),
        hasCompiledTruth: compiledTruth !== null,
        promoted: isPromotedMarker(compiledTruth),
        unreflected: findUnreflected(files, compiledTruth),
      };
    })
    .sort((a, b) => b.count - a.count);
}
