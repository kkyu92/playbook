/**
 * Layer 3 POC Phase 2c — 쿼리 라우터 v0 (규칙 기반)
 *
 * "모든 쿼리에 RAG → Layer 3가 선형 비용으로 회귀" 안티패턴 회피.
 * 에러 키워드 / 명시 트리거 / 기술 용어가 포함된 쿼리만 검색 실행.
 * 일반 대화("안녕", "감사합니다")는 skip.
 *
 * 설계 원칙:
 *  - false negative(검색 놓침) > false positive(불필요 검색)
 *    → 의심스러우면 검색 실행. 비용은 1~2ms(brute force)이므로 허용 범위
 *  - 규칙은 단순하게, 확장은 N=3 패턴으로
 */

// ── 명시 트리거 (사용자가 의도적으로 검색) ──
const EXPLICIT_TRIGGERS = [
  /^\/search\s/i,
  /^검색[:：\s]/,
  /^찾아[:：\s]/,
  /^search[:：\s]/i,
  /^find[:：\s]/i,
];

// ── 에러 키워드 (스택 트레이스, 에러 메시지 패턴) ──
const ERROR_KEYWORDS = [
  // 일반 에러 패턴
  /error/i,
  /에러/,
  /실패/,
  /fail/i,
  /crash/i,
  /exception/i,
  /bug/i,
  /버그/,
  // 기술 에러 패턴
  /exit\s+\d+/i,
  /not found/i,
  /누락/,
  /안 되/,
  /안되/,
  /못 찾/,
  /Library not loaded/i,
  /SIGABRT/i,
  /SIGSEGV/i,
  /undefined is not/i,
  /cannot read prop/i,
  /TypeError/i,
  /SyntaxError/i,
  // CI/CD
  /billing/i,
  /차단/,
  /blocked/i,
  /timeout/i,
];

// ── 기술 용어 (검색 가치가 높은 도메인 키워드) ──
const TECH_KEYWORDS = [
  // 도구/프레임워크
  /mermaid/i,
  /tuist/i,
  /swiftui/i,
  /next\.?js/i,
  /mdx/i,
  /github\s*actions/i,
  /self-hosted/i,
  /runner/i,
  /webpack/i,
  /vite/i,
  // AI/ML
  /프롬프트/,
  /prompt/i,
  /캐싱/,
  /caching/i,
  /임베딩/,
  /embedding/i,
  /rag/i,
  /토큰/,
  /token/i,
  // 패턴
  /패턴/,
  /pattern/i,
  /아키텍처/,
  /architecture/i,
  /circuit\s*breaker/i,
  /fallback/i,
  /validator/i,
  // 하네스
  /하네스/,
  /harness/i,
  /compound/i,
  /journal/i,
  /솔루션/,
  /solution/i,
  // 에이전트 / 멀티에이전트
  /에이전트/,
  /multi-?agent/i,
  /agentic/i,
  /오케스트레이션/,
  /orchestration/i,
  // 평가 / 검증 / 메트릭
  /평가/,
  /evaluation/i,
  /검증/,
  /validation/i,
  /메트릭/,
  /metric/i,
  /grounding/i,
  /근거/,
  // 보안 / 공급망
  /oauth/i,
  /supply\s*chain/i,
  /공급망/,
  // 질문 패턴 (how-to)
  /어떻게/,
  /방법/,
  /how to/i,
  /왜\s/,
  /why\s/i,
  /차이/,
  /비교/,
  /vs\s/i,
];

// ── 무시 패턴 (일반 대화, 검색 불필요) ──
// 인사 패턴은 쿼리 *전체* 가 인사일 때만 skip ($ 앵커). 예전 `^(...)\b` 는 두 결함이 있었다 (cycle 1686):
//  - 접두 매칭이라 "OK 응답인데 에러", "hey 이거 mermaid 에러" 같은 실제 질문을 버림 (false negative)
//  - JS `\b` 는 ASCII 단어 경계라 한글 대안(안녕/감사/네…)은 절대 매칭 안 되는 죽은 코드였음
const SKIP_PATTERNS = [
  /^(안녕(하세요)?|hi|hello|hey|감사(합니다|해요)?|고마워(요)?|thanks?( you)?|좋아(요)?|ok(ay)?|네|ㅇㅇ|ㅋ+|ㅎ+)[\s!.~?ㅋㅎ]*$/i,
];

/**
 * 공백 없는 한 단어 중 검색할 내용이 없는 것 ("abc", "음", "ㅁㄴㅇ", "?").
 * 예전 규칙 `^\S{0,5}$` 는 글자 수만 봐서 한국어 개념어를 버렸다 (cycle 1927):
 * "하네스"·"임베딩"·"드리프트" 는 위키에 제목이 정확히 맞는 글이 있는데 skip 됐고, TECH_KEYWORDS 에 적힌
 * "tuist"·"oauth"·"rag" 도 한 단어로 물으면 이 규칙이 먼저 걸려 키워드 목록이 죽어 있었다.
 * 한글은 1음절에 라틴 2~3자만큼의 뜻이 들어가므로 같은 글자 수 기준을 쓸 수 없다.
 */
function isEmptyOneWord(q, keywordHit) {
  if (/\s/.test(q) || keywordHit) return false;
  if ((q.match(/[가-힣]/g) ?? []).length >= 2) return false;  // 한글 2음절 이상 = 낱말 ("무덤", "토큰")
  if (/[가-힣]/.test(q)) return q.replace(/[^가-힣]/g, "").length < 2;  // "음", "뭐?"
  return q.replace(/[ㄱ-ㅎㅏ-ㅣ]|[^\p{L}\p{N}]/gu, "").length <= 3;  // 자모·기호만, 또는 라틴 3자 이하 ("abc", "ㅁㄴㅇㄹ")
}

/**
 * 쿼리 라우팅 결정.
 *
 * @param {string} query - 사용자 쿼리
 * @returns {{ shouldSearch: boolean, reason: string, confidence: 'high'|'medium'|'low' }}
 */
export function routeQuery(query) {
  const trimmed = query.trim();

  // 1. 무시 패턴 체크 — 한 단어는 키워드 목록에 있으면 길이와 상관없이 검색
  const keywordHit = [...EXPLICIT_TRIGGERS, ...ERROR_KEYWORDS, ...TECH_KEYWORDS].some((p) => p.test(trimmed));
  if (SKIP_PATTERNS.some((p) => p.test(trimmed)) || isEmptyOneWord(trimmed, keywordHit)) {
    return { shouldSearch: false, reason: "skip_pattern", confidence: "high" };
  }

  // 2. 명시 트리거 체크
  for (const pattern of EXPLICIT_TRIGGERS) {
    if (pattern.test(trimmed)) {
      return { shouldSearch: true, reason: "explicit_trigger", confidence: "high" };
    }
  }

  // 3. 에러 키워드 체크
  for (const pattern of ERROR_KEYWORDS) {
    if (pattern.test(trimmed)) {
      return { shouldSearch: true, reason: "error_keyword", confidence: "high" };
    }
  }

  // 4. 기술 용어 체크
  let techHits = 0;
  for (const pattern of TECH_KEYWORDS) {
    if (pattern.test(trimmed)) techHits++;
  }
  if (techHits >= 1) {
    return {
      shouldSearch: true,
      reason: `tech_keyword (${techHits} hits)`,
      confidence: techHits >= 2 ? "high" : "medium",
    };
  }

  // 5. 기본: 검색 실행 — 상단 설계 원칙 "false negative > false positive" 대로.
  //    예전 기본값(skip)은 키워드 목록에 없는 한국어 개념 질문을 정답이 있어도 버렸다
  //    (cycle 1652 실측: "wiki grave 진단법" → --force 시 섹션 제목 정확 일치 1위).
  //    검색 비용은 키워드 ~0.4s 라 skip 이득이 없다. skip 은 1단계 인사/한 단어만.
  return { shouldSearch: true, reason: "default_search", confidence: "low" };
}
