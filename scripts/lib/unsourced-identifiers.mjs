// 생성 entry 에 참고 원문에 없는 보안 식별자 (CVE / GHSA) 가 등장하는지 검사.
//
// cycle 1646 curate: scout entry `cve-2026-111943-*` 가 공개 DB 에 없는 CVE 번호를 제목·본문에
// 박은 채 생성됨 — 원문 기사에도 없던 번호를 모델이 지어낸 것. 사실 확인 불가 → archived.
// 식별자는 "지어내면 그럴듯해 보이고 검증 비용이 큰" 종류라 생성 단계에서 기계적으로 차단한다.
//
// 코드 블록 안 식별자는 예시 데이터 (예: Datalog 예제의 CVE-2023-1234) 라 검사에서 제외.

const IDENTIFIER_RE = /\b(CVE-\d{4}-\d{4,7}|GHSA(?:-[0-9a-z]{4}){3})\b/gi;

function stripFencedCode(text) {
  return String(text || "").replace(/```[\s\S]*?```/g, "");
}

/**
 * @param {{title?: string, description?: string, body?: string}} payload
 * @param {string} sourceText — 생성에 준 원문 (주제 + 참고 컨텍스트)
 * @returns {string[]} 원문에 없는 식별자 (대문자 정규화, 중복 제거)
 */
export function findUnsourcedIdentifiers(payload, sourceText) {
  const source = String(sourceText || "").toUpperCase();
  const prose = [payload?.title, payload?.description, stripFencedCode(payload?.body)].join("\n");
  const found = new Set();
  for (const m of prose.matchAll(IDENTIFIER_RE)) {
    const id = m[1].toUpperCase();
    if (!source.includes(id)) found.add(id);
  }
  return [...found];
}

// ── 제목·설명의 버전 붙은 이름 / 수치 (cycle 1650) ─────────────────────────
//
// cycle 1649 curate: "Claude Fable 5.2 & Mythos 5.2 … 출력 속도를 최대 30% 향상" 처럼
// 확인 안 되는 모델명·수치가 entry 의 핵심 (제목·설명) 이 된 사례가 archive 대상의 다수.
// 본문까지 검사하면 예시·일반론 수치 오탐이 커서, 독자가 먼저 보고 검색에도 쓰이는
// 제목·설명만 본다. 원문 비교는 공백·하이픈·대소문자를 무시 ("GPT 5.6" == "GPT-5.6").

const VERSIONED_NAME_RE = /\b([A-Z][A-Za-z]*[ -]v?\d+(?:\.\d+)+|[A-Z][A-Za-z]*-\d+)\b/g;
const FIGURE_RE = /(\$\s?\d[\d,]*(?:\.\d+)?|\d+(?:\.\d+)?\s?%)/g;

function squash(text) {
  return String(text || "").toLowerCase().replace(/[\s\-,]/g, "");
}

/**
 * @param {{title?: string, description?: string}} payload
 * @param {string} sourceText
 * @returns {string[]} 원문에 없는 버전 붙은 이름·수치 (첫 등장 표기, 중복 제거)
 */
export function findUnsourcedClaims(payload, sourceText) {
  const source = squash(sourceText);
  const head = [payload?.title, payload?.description].join("\n");
  const found = new Map();
  for (const re of [VERSIONED_NAME_RE, FIGURE_RE]) {
    for (const m of head.matchAll(re)) {
      const token = m[1].trim();
      // CVE/GHSA 는 findUnsourcedIdentifiers 가 담당
      if (/^(CVE|GHSA)-/i.test(token)) continue;
      const key = squash(token);
      if (!source.includes(key) && !found.has(key)) found.set(key, token);
    }
  }
  return [...found.values()];
}
