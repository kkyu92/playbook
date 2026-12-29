#!/usr/bin/env node
/**
 * 키워드 (BM25) 검색 임계값 측정 — 재현율 / 오탐률을 minCoverage 별로 출력.
 *
 * cycle 1663 이 0.45 를 정할 때 쓴 질문 세트가 남지 않아 1791 에서 다시 만들어야 했다. 임계값이나
 * 판정 로직을 바꿀 땐 이 스크립트로 전후를 잰다. 위키가 자라면 숫자는 바뀐다 (콘텐츠 의존이라 vitest 아님).
 *
 *   node scripts/bench-keyword-search.mjs            # 0.40~0.70 곡선
 *   node scripts/bench-keyword-search.mjs 0.5 -v     # 한 값, 놓친 질문·오탐 목록
 *
 * RECALL: [질문, 들어 있어야 할 slug 조각] — top-3 안에 있으면 재현.
 * ABSENT: 위키에 없는 주제 — 결과가 하나라도 나오면 오탐.
 */
import { keywordSearch, DEFAULT_MIN_COVERAGE } from "./lib/keyword-search.mjs";
import { collectChunks } from "./lib/content-chunks.mjs";

const RECALL = [
  ["notify-workers heredoc EOF 누락", "notify-workers-heredoc-eof-gap"],
  ["결제 차단으로 모든 워크플로 막힘", "billing-block-all-workflows-blocked"],
  ["이슈 본문 제어문자 jq 파싱 실패", "issue-body-control-chars-jq"],
  ["npm audit 단계 || true 가 critical 권고를 숨김", "audit-step-or-true-hid-critical"],
  ["월간 워크플로 실패를 이슈 본문 길이 제한 때문에 못 봄", "monthly-workflow-failed-unnoticed"],
  ["INDEX.md rebase 충돌 자동 재생성", "index-md-rebase-conflict"],
  ["active-cycle PID pgrep 오인", "active-cycle-pid-pgrep-blind"],
  ["무인 claude 실행이 기본 모델 한도에 걸림", "unattended-claude-default-model-limit"],
  ["Mermaid subgraph 공백 자동 수정", "mermaid-subgraph-space-autofix"],
  ["gap-pull 근사 중복 주제 반복 생성", "gap-pull-near-duplicate"],
  ["본문 잘림으로 코드 펜스가 닫히지 않음", "truncated-body-unclosed-fence"],
  ["MDX 중괄호 JSX 함정", "llm-curly-brace-jsx-trap"],
  ["비교 연산자 꺾쇠가 JSX 태그로 해석됨", "comparison-operator-jsx-tag-trap"],
  ["코드 예제가 한 번도 파싱 검증되지 않음", "code-examples-never-parsed"],
  ["Mermaid 정규식 검사가 깨진 다이어그램을 놓침", "mermaid-regex-validator-missed"],
  ["Claude CLI 사용량 한도를 인증 실패로 오분류", "claude-cli-usage-limit-misclassified"],
  ["Supabase Cloudflare 게이트웨이 타임아웃 Sentry 노이즈", "supabase-cloudflare-gateway-timeout"],
  ["Vercel 결제 필요로 배포 비활성화", "vercel-deployment-disabled-payment"],
  ["useEffect 안 setState eslint 경고", "navlinks-setstate-in-useeffect"],
  ["푸시 정책 때문에 의존 워크플로가 조용히 죽음", "push-policy-dependent-workflow-silent-death"],
  // cycle 2003: 영문 어형 (복수형·-ing·-ed) 이 문서와 다른 질문 — stemEn 전엔 셋 다 0건
  ["heredocs EOF", "notify-workers-heredoc-eof-gap"],
  ["Mermaid rendering errors", "mermaid-regex-validator-missed"],
  ["Vercel deployments disabled", "vercel-deployment-disabled-pa"],
];
const ABSENT = [
  "축구 오프사이드 규칙 설명", "파스타 토마토 소스 레시피", "주식 배당금 세금 계산", "아파트 전세 계약 주의사항",
  "고양이 사료 추천 기준", "엑셀 피벗 테이블 사용법", "스위프트 UI 애니메이션 성능", "유니티 물리 엔진 충돌 판정",
  "포토샵 레이어 마스크 사용", "자전거 체인 윤활 주기", "영어 회화 발음 교정", "블록체인 스마트 컨트랙트 가스비 최적화",
  "안드로이드 젯팩 컴포즈 리컴포지션 최소화", "러스트 소유권 빌림 검사기 오류", "스프링 부트 트랜잭션 전파 속성",
  "오라클 데이터베이스 파티셔닝 전략", "쿠버네티스 헬름 차트 롤백", "자바 가비지 컬렉션 튜닝", "웹소켓 재연결 지수 백오프",
  "아이폰 배터리 수명 연장", "골프 스윙 자세 교정", "부동산 취득세 계산", "와인 페어링 기본 원칙", "마라톤 훈련 계획 수립",
  "기타 코드 바꾸기 연습", "일본 여행 교통패스 비교", "커피 원두 로스팅 단계", "사진 노출 삼각형 설명", "피아노 페달 사용법",
  "세탁기 드럼 청소 방법",
];

function measure(chunks, minCoverage) {
  const missed = [];
  for (const [q, slug] of RECALL) {
    const { results } = keywordSearch(q, chunks, { topK: 3, minCoverage });
    if (!results.some((x) => x.slug.includes(slug))) missed.push(`${q} -> ${results[0]?.slug ?? "(none)"}`);
  }
  const falsePositives = [];
  for (const q of ABSENT) {
    const { results } = keywordSearch(q, chunks, { topK: 3, minCoverage });
    if (results.length) falsePositives.push(`${q} -> ${results[0].slug} :: ${results[0].h2_title}`);
  }
  return { missed, falsePositives };
}

const args = process.argv.slice(2);
const verbose = args.includes("-v");
const fixed = args.find((a) => !a.startsWith("-"));
const { chunks } = collectChunks();
const values = fixed ? [Number(fixed)] : [0.4, 0.45, 0.5, 0.55, 0.6, 0.65, 0.7];
for (const mc of values) {
  const { missed, falsePositives } = measure(chunks, mc);
  const mark = mc === DEFAULT_MIN_COVERAGE ? "  ← 현재" : "";
  console.log(`minCoverage=${mc.toFixed(2)}  재현 ${RECALL.length - missed.length}/${RECALL.length}  오탐 ${falsePositives.length}/${ABSENT.length}${mark}`);
  if (verbose) {
    for (const m of missed) console.log(`  놓침: ${m}`);
    for (const f of falsePositives) console.log(`  오탐: ${f}`);
  }
}
