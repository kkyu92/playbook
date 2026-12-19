import fs from "fs";
import path from "path";

const RAW_DIRS = ["raw-sources", "raw-sources/_archive"];

function locate(raw, root) {
  if (fs.existsSync(path.join(root, raw))) return { exact: true, found: raw };
  const base = path.basename(raw);
  const found = RAW_DIRS.map((d) => `${d}/${base}`).find((p) => fs.existsSync(path.join(root, p)));
  return { exact: false, found };
}

/**
 * frontmatter raw_source 가 가리키는 원본이 어디에도 없는 entry 목록 [{ slug, raw }].
 *
 * 배경 (cycle 1771): 닫힌 저널 PR 에서 글만 main 으로 옮기고 원본을 빠뜨린 4건 (Journal 092~095) 이
 * 검사에 안 걸린 채 남아 있었다.
 */
export function findMissingRawSources(entries, root = process.cwd()) {
  return entries
    .filter((e) => typeof e.frontmatter.raw_source === "string")
    .map((e) => ({ slug: e.slug, raw: e.frontmatter.raw_source }))
    .filter(({ raw }) => !locate(raw, root).found);
}

/**
 * 원본은 있지만 raw_source 경로가 틀린 entry 목록 [{ slug, raw, actual }].
 * raw-archive.mjs 가 raw-sources/ → raw-sources/_archive/ 로 옮기면서 글의 경로를 안 고친 경우 (cycle 1818: 31건).
 * 글을 읽고 경로를 따라간 쪽은 파일이 없다고 본다. 고치는 법: node scripts/raw-archive.mjs
 */
export function findStaleRawSources(entries, root = process.cwd()) {
  return entries
    .filter((e) => typeof e.frontmatter.raw_source === "string")
    .map((e) => ({ slug: e.slug, raw: e.frontmatter.raw_source, ...locate(e.frontmatter.raw_source, root) }))
    .filter((r) => !r.exact && r.found)
    .map(({ slug, raw, found }) => ({ slug, raw, actual: found }));
}

/** frontmatter 의 raw_source 줄만 newPath 로 바꾼 글 전체. 다른 줄·따옴표 유무는 그대로 둔다. 바꿀 줄이 없으면 null */
export function relinkRawSource(text, newPath) {
  const m = text.match(/^---\r?\n[\s\S]*?\r?\n---/);
  if (!m) return null;
  const re = /^raw_source:([ \t]*)(["']?)[^\r\n]*?\2[ \t]*$/m;
  if (!re.test(m[0])) return null;
  const fm = m[0].replace(re, (_, sp, q) => `raw_source:${sp || " "}${q}${newPath}${q}`);
  return fm + text.slice(m[0].length);
}
