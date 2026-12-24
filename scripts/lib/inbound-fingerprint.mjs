// auto-ingest.yml 의 inbound 이슈 fingerprint 처리 (cycle 1806).
//
// 이전: fingerprint 를 30자로 잘라 제목 태그 `[fp:...]` 로 쓰고, 열린 이슈 제목에 그 태그가
// 있으면 "재발" 코멘트로 흡수했다. 앞 30자가 같은 서로 다른 오류가 한 이슈에 묻혔다
// (raw-sources 실측: 서로 다른 fingerprint 5353개 중 25개 접두사에서 충돌.
// #4192 는 egress 한도 초과로 열렸는데 다른 Sentry 오류 5종을 재발로 흡수,
// #2275·#1963·#1770 은 서로 다른 브랜치 CI 실패 4~5건씩 흡수).
//
// 지금: 제목 태그는 80자까지, 같은 이슈인지는 본문 `**Fingerprint:** \`...\`` 줄을
// 정규화해 전체 비교한다. 제목 태그 형식이 바뀌어도 이미 열린 이슈가 그대로 매칭된다.

const MAX_TAG = 80;

/**
 * fingerprint 정규화 — 제목 태그·raw 파일명·dedup 비교에 같은 값을 쓴다.
 * 끝의 날짜(-YYYY-MM-DD)는 발생 시각이지 실패 종류가 아니라 뺀다
 * (blog-autopilot `claude-cli-token-dead-2026-12-19` — 이전에는 30자 절단이 우연히 월 단위로 묶었다).
 */
export function normalizeFingerprint(raw) {
  // 소문자부터: 대문자를 허용 외 문자로 지우면 `ABC-timeout`·`XYZ-timeout` 이 둘 다 `timeout` 이 되어
  // 서로 다른 오류가 한 이슈로 합쳐진다 (cycle 1896 실물 대조 — 실데이터는 아직 전부 소문자)
  return String(raw ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .replace(/-\d{4}-\d{2}-\d{2}$/, "")
    .slice(0, MAX_TAG)
    .replace(/-$/, "");
}

const BODY_FP = /\*\*Fingerprint:\*\*\s*`([^`]*)`/;

/**
 * 열린 inbound 이슈 중 같은 fingerprint 의 가장 최근 이슈 번호. 없으면 null.
 * - fingerprint 가 있으면 본문 Fingerprint 줄을 정규화해 전체 일치로 비교 (제목 접두사 매칭 X)
 * - 없으면(자동 해시) 제목 태그 정확 일치
 */
export function findOpenIssue(issues, { fingerprint, tag }) {
  const fp = normalizeFingerprint(fingerprint);
  const hit = (issue) => {
    if (fp) {
      const m = BODY_FP.exec(issue.body ?? "");
      return !!m && normalizeFingerprint(m[1]) === fp;
    }
    return !!tag && (issue.title ?? "").includes(`[fp:${tag}]`);
  };
  const matches = (issues ?? []).filter(hit).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  return matches.length ? matches[0].number : null;
}
