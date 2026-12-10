/**
 * entry status 판정 — scripts 공용 단일 정의.
 *
 * 배경 (cycle 1645): "archived" 판정이 scripts 7곳에 각자 문자열 비교로 흩어져 있었음
 * (archived-links / wiki-grave 의 isArchived 2벌 + lint/entry-dedup/content-chunks/manifest 인라인).
 * 보관 정책이 바뀌면 (예: 새 퇴역 status 추가) 한 곳만 고치면 되도록 모음.
 * src 쪽 대응 정의: src/lib/content.ts isArchived (frontmatter 기준, 같은 규칙).
 */

export const ARCHIVED_STATUS = "archived";

/** frontmatter.status 값이 보관 상태인지. */
export const isArchivedStatus = (status) => status === ARCHIVED_STATUS;

/** manifest/로더 entry ({ frontmatter }) 가 보관 상태인지. entry 가 없으면 false. */
export const isArchived = (e) => isArchivedStatus(e?.frontmatter?.status);
