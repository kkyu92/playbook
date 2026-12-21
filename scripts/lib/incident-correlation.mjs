// Phase 4a D5 — fingerprint-based correlation between incident and lesson Issues
//
// auto-ingest.yml 가 Issue title 에 `[fp:abc12345]` 박제 → incident-followup.yml
// 가 워커의 lesson 커밋 본문에서 같은 fingerprint 를 찾는다. 3일 후에도 없으면 워커 reminder.
//
// 이전에는 lesson Issue/PR 제목의 [fp:] 와 비교했는데, lesson 의 fp 는 커밋 sha 라
// incident 의 fp 와 같을 수 없었다 (cycle 1771 실측: incident 759종 ∩ lesson 1,045종 = 0).

const FP_PATTERN = /\[fp:([a-z0-9-]+)\]/;
const DEFAULT_REMINDER_DAYS = 3;
const MS_PER_DAY = 24 * 60 * 60 * 1000;
// auto-ingest.yml 의 FP_SHORT 가 자르는 길이 (cut -c1-30)
const FP_MAX_LENGTH = 30;

// 외부 장애(결제 차단·플랫폼 다운) 로 분류돼 추적용으로 열어둔 incident 라벨 (cycle 1660).
// 워커가 lesson 을 쓸 일이 아니라 해소를 기다리는 상태 — reminder 대상에서 뺀다.
// 이 필터가 없을 때 Vercel 402 차단이 올 때마다 moneyball 에 "Lesson pending" 4건씩 생성됨
// (10-31·11-22·12-09, cycle 1690 실측).
export const BLOCKED_EXTERNAL_LABEL = "blocked-external";

/**
 * gh `--json labels` 는 [{name}] 배열, 테스트/수동 입력은 문자열 배열일 수 있음.
 * @param {{labels?: Array<string|{name:string}>}} issue
 */
export function isBlockedExternal(issue) {
  return (issue.labels || []).some(
    (l) => (typeof l === "string" ? l : l?.name) === BLOCKED_EXTERNAL_LABEL,
  );
}

/**
 * Issue title 에서 fingerprint 추출.
 * @param {string} title
 * @returns {string|null}
 */
export function extractFingerprint(title) {
  if (!title) return null;
  const m = title.match(FP_PATTERN);
  return m ? m[1] : null;
}

/**
 * lesson 커밋이 이 incident 에 대한 것인지 — 본문에 fp 가 온전한 토큰으로 있고, incident 이후에 쓰였는지.
 * 날짜를 보는 이유: `health-alert-failure` 처럼 재사용되는 fp 는 예전 lesson 하나가 이후의 모든
 * 재발을 가리게 된다.
 * @param {{body?: string, createdAt: string}} lesson
 * @param {string} fp
 * @param {string} incidentCreatedAt
 */
export function lessonCovers(lesson, fp, incidentCreatedAt) {
  if (new Date(lesson.createdAt) < new Date(incidentCreatedAt)) return false;
  // 30자에서 잘린 fp 는 워커가 원래의 긴 값을 적을 수 있으므로 뒤쪽 경계를 보지 않는다
  const end = fp.length >= FP_MAX_LENGTH ? "" : "(?![a-z0-9-])";
  return new RegExp(`(?<![a-z0-9-])${fp}${end}`).test(lesson.body || "");
}

/**
 * 미해결 (lesson 없는) incident 식별.
 *
 * @param {Array<{number: number, title: string, createdAt: string, labels?: Array<string|{name:string}>}>} incidents
 * @param {Array<{title: string, body: string, createdAt: string}>} lessons - 워커의 lesson 커밋
 * @param {Date} now - reference time
 * @param {number} reminderDays - days after incident before reminder fires
 * @returns {Array} unacknowledged incidents (fingerprint extractable + 미해결 + 기간 충족 + blocked-external 아님)
 */
export function findUnacknowledgedIncidents(
  incidents,
  lessons,
  now,
  reminderDays = DEFAULT_REMINDER_DAYS,
) {
  const reminderCutoff = new Date(now.getTime() - reminderDays * MS_PER_DAY);

  const filtered = incidents.filter((inc) => {
    if (isBlockedExternal(inc)) return false;
    const fp = extractFingerprint(inc.title);
    if (!fp) return false;
    if (lessons.some((l) => lessonCovers(l, fp, inc.createdAt))) return false;

    const createdAt = new Date(inc.createdAt);
    if (createdAt > reminderCutoff) return false;

    return true;
  });

  // 같은 fp 의 incident 가 hub 에 여러 건 박혀있어도 reminder 는 1건만 — 가장 오래된 incident 유지.
  // gh API eventual consistency 로 workflow loop 의 dedup 검사가 같은 cron run 안에서 무력화되는 결함 차단.
  const oldestByFp = new Map();
  for (const inc of filtered) {
    const fp = extractFingerprint(inc.title);
    const existing = oldestByFp.get(fp);
    if (!existing || new Date(inc.createdAt) < new Date(existing.createdAt)) {
      oldestByFp.set(fp, inc);
    }
  }
  return Array.from(oldestByFp.values());
}

/**
 * 워커 저장소에 남은 reminder 중 닫아야 할 것 — 가리키는 허브 incident 가 이미 닫힌 경우.
 * 허브는 incident 가 복구되면 닫지만 reminder 는 "수동 close" 라 열린 채 남았다 (cycle 1849 실측:
 * blog-autopilot 9월분 2건, moneyball 12-09분 4건이 13~98일째 열림). 열린 reminder 는 같은 fp 의
 * 새 incident reminder 를 dedup 으로 막기도 한다.
 *
 * @param {Array<{number: number, body?: string}>} reminders - 워커의 열린 lesson-pending 이슈
 * @param {(hubIssue: number) => string|null} hubState - 허브 이슈 상태 ("OPEN"/"CLOSED"), 조회 실패면 null
 * @returns {Array<{number: number, hubIssue: number}>}
 */
export function findStaleReminders(reminders, hubState) {
  return reminders.flatMap((r) => {
    const m = (r.body || "").match(/\*\*Hub incident:\*\*\s*https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/issues\/(\d+)/);
    if (!m) return [];
    const hubIssue = Number(m[1]);
    return hubState(hubIssue) === "CLOSED" ? [{ number: r.number, hubIssue }] : [];
  });
}
