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
// README 의 _compiled-truth schema 는 값을 "완료 / 진행 중 / 미착수" 로 적게 한다. 실제 파일들은 "✅ 완료" 를 쓴다.
// 둘 다 승격으로 본다 (cycle 1942: ✅ 만 보던 판정이 schema 대로 "완료" 라고 쓴 카테고리를 계속 승격 후보로 올렸다).
// 굵게 표시 유무·콜론 위치(**승격**: / **승격:**)도 가리지 않는다.
const PROMOTED_LINE = /^[\s>*-]*(?:\*\*)?코드 게이트 승격(?:\*\*)?\s*:\s*(?:\*\*)?\s*(.*)$/gm;

export function isPromotedMarker(compiledTruth) {
  if (typeof compiledTruth !== "string") return false;
  for (const [, value] of compiledTruth.matchAll(PROMOTED_LINE)) {
    if (/^✅/.test(value.trim()) || /^완료(?![가-힣])/.test(value.trim())) return true;
  }
  return false;
}

function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * compiled-truth 본문에 파일명(확장자 제외)이 안 나오는 솔루션 목록. compiled-truth 없으면 [] (작성 전 단계는 승격 스캔 몫).
 * 이름 뒤에 글자·숫자·하이픈이 이어지면 다른 파일 이름의 앞부분일 뿐이라 언급으로 치지 않는다
 * (cycle 1942: `2026-12-01-hydration` 이 `2026-12-01-hydration-mismatch` 안에 들어 있어 반영된 것으로 판정됐다).
 */
export function findUnreflected(solutionFiles, compiledTruth) {
  if (typeof compiledTruth !== "string") return [];
  return solutionFiles.filter((f) => {
    const name = escapeRegExp(f.replace(/\.md$/, ""));
    return !new RegExp(`(?<![\\w-])${name}(?![\\w-])`).test(compiledTruth);
  });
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
