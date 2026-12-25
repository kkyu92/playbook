// frontmatter 목록 필드(tags·connections·workers) 타입 검사 — generate-content-manifest·lint-content 공용.
//
// 기준은 src/lib/schema.ts 의 z.array(z.string()). 문자열 한 줄을 적으면 connections 는 글자마다
// 그래프 노드가 생기고(c, o, n, ...), tags 문자열은 summary-card 의 tags.map 에서 화면이 죽는다 (cycle 1885).
// cycle 1933: 이 검사가 manifest 생성기에만 있어서, CI 가 빌드보다 먼저 돌리는 `lint:wiki --strict` 는
// connections: [42] 같은 값에서 파일 이름 없는 TypeError (conn.includes is not a function) 로 죽었다.

export const LIST_FIELDS = ["tags", "connections", "workers"];

const isStringList = (v) => Array.isArray(v) && v.every((x) => typeof x === "string");

/** 목록 필드 타입 오류 메시지. 없으면 빈 배열. 값이 없는(undefined/null) 필드는 기본값 [] 로 처리되므로 오류 아님. */
export function listFieldErrors(data) {
  const errors = [];
  for (const field of LIST_FIELDS) {
    const v = data[field];
    if (v === undefined || v === null || isStringList(v)) continue;
    const shown = Array.isArray(v) ? JSON.stringify(v) : `${typeof v} ${JSON.stringify(v)}`;
    errors.push(`${field} must be a list of strings like [a, b], got: ${shown}`);
  }
  return errors;
}

/**
 * 다른 검사가 죽지 않도록 목록 필드를 문자열 배열로 맞춘 복사본. 배열이면 문자열 항목만 남기고,
 * 배열이 아니면 [] — 문자열 한 줄을 그대로 두면 for...of 가 글자마다 돌아 엉뚱한 경고가 쏟아진다.
 * 오류 자체는 listFieldErrors 로 따로 보고한다.
 */
export function sanitizeListFields(data) {
  const out = { ...data };
  for (const field of LIST_FIELDS) {
    const v = data[field];
    if (v === undefined || v === null || isStringList(v)) continue;
    out[field] = Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
  }
  return out;
}
