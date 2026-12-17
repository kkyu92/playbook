import fs from "fs";
import path from "path";

/**
 * frontmatter raw_source 가 가리키는 원본이 실제로 없는 entry 목록 [{ slug, raw }].
 * raw-archive.mjs 가 raw-sources/ → raw-sources/_archive/ 로 옮기므로 파일 이름으로 두 곳을 다 본다.
 *
 * 배경 (cycle 1771): 닫힌 저널 PR 에서 글만 main 으로 옮기고 원본을 빠뜨린 4건 (Journal 092~095) 이
 * 검사에 안 걸린 채 남아 있었다.
 */
export function findMissingRawSources(entries, root = process.cwd()) {
  const dirs = ["raw-sources", "raw-sources/_archive"].map((d) => path.join(root, d));
  return entries
    .filter((e) => typeof e.frontmatter.raw_source === "string")
    .map((e) => ({ slug: e.slug, raw: e.frontmatter.raw_source }))
    .filter(({ raw }) => !dirs.some((d) => fs.existsSync(path.join(d, path.basename(raw)))));
}
