// frontmatter 목록 필드(tags·connections·workers) 타입 검사 — generate-content-manifest·lint-content 공용.
//
// 기준은 src/lib/schema.ts 의 z.array(z.string()). 문자열 한 줄을 적으면 connections 는 글자마다
// 그래프 노드가 생기고(c, o, n, ...), tags 문자열은 summary-card 의 tags.map 에서 화면이 죽는다 (cycle 1885).
// cycle 1933: 이 검사가 manifest 생성기에만 있어서, CI 가 빌드보다 먼저 돌리는 `lint:wiki --strict` 는
// connections: [42] 같은 값에서 파일 이름 없는 TypeError (conn.includes is not a function) 로 죽었다.

export const LIST_FIELDS = ["tags", "connections", "workers"];

const isStringList = (v) => Array.isArray(v) && v.every((x) => typeof x === "string");

/** 목록 필드 타입·중복 항목 오류 메시지. 없으면 빈 배열. 값이 없는(undefined/null) 필드는 기본값 [] 로 처리되므로 오류 아님. */
export function listFieldErrors(data) {
  const errors = [];
  for (const field of LIST_FIELDS) {
    const v = data[field];
    if (v === undefined || v === null) continue;
    if (isStringList(v)) {
      // cycle 2012: summary-card·harness-journal 이 tag 값 자체를 React key 로 쓴다. 같은 태그가 두 번 든 글
      // (prompt-versioning-and-testing) 은 key 가 겹쳐 태그 칩이 두 번 나오고 React 경고가 났다. 타입 검사만 있어 통과.
      const dups = [...new Set(v.filter((x, i) => v.indexOf(x) !== i))];
      if (dups.length) errors.push(`${field} has duplicate items: ${JSON.stringify(dups)}`);
      continue;
    }
    const shown = Array.isArray(v) ? JSON.stringify(v) : `${typeof v} ${JSON.stringify(v)}`;
    errors.push(`${field} must be a list of strings like [a, b], got: ${shown}`);
  }
  return errors;
}

// cycle 1935: title·description 도 schema.ts 는 z.string() 인데 zod 검사는 admin API 편집 경로에만 있다.
// LLM 파이프라인이 직접 쓴 `title: 123`·`title: true`·`title: ""` 는 lint·validate·manifest 를 모두 통과하고,
// 검색창(search-dialog.tsx)의 e.title.toLowerCase() 에서 아무 검색어나 치는 순간 검색이 통째로 죽는다.
export const TEXT_FIELDS = ["title", "description"];

/** 글자 필드 타입 오류 메시지. 값이 없는 경우는 manifest 생성기의 필수 필드 검사가 따로 잡으므로 여기선 건너뛴다. */
export function textFieldErrors(data) {
  const errors = [];
  for (const field of TEXT_FIELDS) {
    const v = data[field];
    if (v === undefined || v === null) continue;
    if (typeof v === "string" && v.trim()) {
      // cycle 2011: 생성 응답의 제목에 줄바꿈이 섞인 글 9편이 YAML `|-` 블록으로 저장돼 통과했다.
      // 한 줄 자리(목록·<title>·피드 항목·INDEX.md 목록 줄)에서 글이 두 줄로 쪼개진다.
      if (/[\r\n]/.test(v)) errors.push(`${field} must be a single line, got: ${JSON.stringify(v)}`);
      continue;
    }
    const shown = typeof v === "string" ? "빈 문자열" : `${typeof v} ${JSON.stringify(v)}`;
    errors.push(`${field} must be a non-empty string, got: ${shown}`);
  }
  return errors;
}

// cycle 1937: 날짜 필드. date 형식 검사는 manifest 생성기에만 있어 CI 가 먼저 돌리는 lint 를 지나쳤고,
// last_verified 는 아무도 검사하지 않았다. 형식이 틀린 last_verified("2026.12.17"·"미검증") 는
// 대시보드(coverage-analyzer monthsSince → 0)에선 "절대 안 오래됨", lint Stale(daysSince → Infinity)에선
// "언제나 오래됨" 으로 정반대로 읽힌다. 따옴표 없는 값은 YAML 이 Date 객체로 읽어 정렬(localeCompare)에서 죽는다.
export const DATE_FIELDS = ["date", "last_verified"];

/** 날짜 필드 형식 오류 메시지. 값이 없으면 건너뛴다 (date 누락은 manifest 필수 필드 검사가 잡는다). */
export function dateFieldErrors(data) {
  const errors = [];
  for (const field of DATE_FIELDS) {
    const v = data[field];
    if (v === undefined || v === null) continue;
    if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(new Date(v).getTime())) continue;
    const isDate = v instanceof Date;
    const shown = isDate ? (isNaN(v.getTime()) ? "Invalid Date" : v.toISOString().slice(0, 10)) : String(v);
    errors.push(`${field} must be a quoted "YYYY-MM-DD" string, got: ${shown} (${isDate ? "unquoted → YAML Date" : typeof v})`);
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

// cycle 1936: quiz 는 schema.ts 의 quizQuestionSchema (question 문자열 · choices 문자열 2개+ · answer 0 기반 정수)
// 인데 어떤 검사도 이 모양을 보지 않았다. validate-content 의 options→choices 자동 교정은 블록 형식
// (`options:` 다음 줄 `- x`) 만 고쳐서, 한 줄 형식 `options: [x, y]` 는 그대로 통과하고 글 화면이
// quiz.tsx 의 q.choices.map 에서 죽는다. answer: "1" (문자열)·answer 가 보기 수 이상(1 기반으로 적음)이면
// 화면은 뜨지만 정답을 골라도 항상 오답 처리된다 — 아무도 알아채지 못하는 실패.
/** quiz 필드 형식 오류 메시지. 없으면 빈 배열. */
export function quizFieldErrors(data) {
  const q = data.quiz;
  if (q === undefined || q === null) return [];
  if (!Array.isArray(q)) return [`quiz must be a list of questions, got: ${typeof q}`];
  const errors = [];
  q.forEach((item, i) => {
    const at = `quiz[${i}]`;
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      errors.push(`${at} must be an object with question/choices/answer`);
      return;
    }
    if (typeof item.question !== "string" || !item.question.trim()) errors.push(`${at}.question must be a non-empty string`);
    const choices = item.choices;
    if (!Array.isArray(choices) || choices.length < 2 || !choices.every((c) => typeof c === "string")) {
      const hint = item.options !== undefined ? " (options 가 아니라 choices)" : "";
      errors.push(`${at}.choices must be a list of 2+ strings${hint}`);
    }
    const n = Array.isArray(choices) ? choices.length : 0;
    if (!Number.isInteger(item.answer) || item.answer < 0 || (n > 0 && item.answer >= n)) {
      errors.push(`${at}.answer must be a 0-based index into choices (0..${Math.max(n - 1, 0)}), got: ${typeof item.answer} ${JSON.stringify(item.answer)}`);
    }
    if (item.explanation !== undefined && item.explanation !== null && typeof item.explanation !== "string") {
      errors.push(`${at}.explanation must be a string`);
    }
  });
  return errors;
}

// cycle 1955: confidence 는 화면이 CONFIDENCE_LABELS[confidence] (1~5 정수 색인) 로 라벨을 찾는다.
// manifest 생성기의 검사는 "1~5 사이 숫자" 만 봐서 confidence: 2.5 가 통과했고 라벨이 빈칸으로 나왔다.
// lint 는 confidence 를 아예 검사하지 않아 CI 가 빌드보다 먼저 돌리는 lint:wiki --strict 를 그대로 지나갔다.
/** confidence 오류 메시지. 값이 없으면 건너뛴다 (기본값 1). */
export function confidenceFieldErrors(data) {
  const v = data.confidence;
  if (v === undefined || v === null) return [];
  if (Number.isInteger(v) && v >= 1 && v <= 5) return [];
  return [`confidence must be an integer 1..5, got: ${typeof v} ${JSON.stringify(v)}`];
}

// cycle 1956: series 는 사이드바가 subGroups[series] 객체 키로 묶고 SERIES_LABELS[series] 로 라벨을 찾는다.
// 아무 검사도 없어서 series: constructor·toString·__proto__ 는 Object.prototype 값을 집어 .push 에서 사이드바
// (모든 페이지 레이아웃)가 죽었고, 목록에 없는 이름(/curate-inbound 템플릿의 harness-journal 등)은
// 저널 append-only 검사·/harness-journal 목록에서 조용히 빠졌다. 목록은 src/lib/schema.ts SERIES_LABELS 와
// 같아야 한다 — tests/series-sync.test.ts 가 검증. 새 시리즈는 두 곳에 한 줄씩.
export const SERIES_KEYS = ["playbook-journal"];

// cycle 1984: 저널 폴더와 series 는 짝이다. journal/ 96편 중 011 하나만 series 가 빠져 사이드바에서
// Playbook Journal 묶음이 아니라 Harness Engineering 일반 글 사이에 섞여 있었고, lint 의 저널 태그 집계에서도 빠졌다.
// 값 검사만 있어 "없음" 은 일반 글로 통과했다. 폴더 ↔ series 를 양쪽으로 묶는다.
const JOURNAL_DIR = "journal/";
const JOURNAL_SERIES = "playbook-journal";

/**
 * series 오류 메시지. 값이 없으면 일반 글로 보고 건너뛴다.
 * slug(content/ 기준, 확장자 없음 또는 있음)를 주면 저널 폴더 ↔ series 짝도 검사한다.
 */
export function seriesFieldErrors(data, slug) {
  const v = data.series;
  const errors = [];
  if (v !== undefined && v !== null && !(typeof v === "string" && SERIES_KEYS.includes(v))) {
    errors.push(`series must be one of ${SERIES_KEYS.join(", ")} (src/lib/schema.ts SERIES_LABELS), got: ${typeof v} ${JSON.stringify(v)}`);
  }
  if (typeof slug === "string") {
    const inJournal = slug.replace(/\\/g, "/").startsWith(JOURNAL_DIR);
    if (inJournal && v !== JOURNAL_SERIES) {
      errors.push(`content/journal/ 글은 series: ${JOURNAL_SERIES} 가 필요하다 (사이드바 저널 묶음·저널 검사 기준), got: ${JSON.stringify(v ?? null)}`);
    } else if (!inJournal && v === JOURNAL_SERIES) {
      errors.push(`series: ${JOURNAL_SERIES} 는 content/journal/ 글에만 쓴다`);
    }
  }
  return errors;
}

// cycle 2013: 관리자 편집 API(src/app/api/admin/entries)는 zod frontmatterSchema 만 봤다. zod 는 빈 제목·줄바꿈 제목·
// "2026.12.30" 날짜·중복 태그·보기 수를 넘는 quiz answer·series 빠진 저널 글을 통과시켜, 저장 즉시 main 커밋이
// CI 의 lint:wiki --strict 에서 막혔다 (8종 재현). 검사 목록을 한 곳에 모아 lint 와 관리자 저장이 같은 기준을 쓴다.
/** lint 와 관리자 저장 경로가 같이 쓰는 frontmatter 필드 검사 전부. slug 는 content/ 기준 경로(저널 폴더 짝 검사용). */
export function frontmatterFieldErrors(data, slug) {
  return [
    ...listFieldErrors(data),
    ...textFieldErrors(data),
    ...dateFieldErrors(data),
    ...quizFieldErrors(data),
    ...confidenceFieldErrors(data),
    ...seriesFieldErrors(data, slug),
  ];
}
