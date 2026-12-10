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
