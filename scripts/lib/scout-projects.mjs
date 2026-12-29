/**
 * 긱뉴스 스카우트가 기사를 매칭하는 프로젝트 목록 (허브 + 워커).
 *
 * 워커 등록부는 workers.config.json 이다. 이 목록은 스카우트 전용 관심사(direction)를 더 담을 뿐이라
 * 등록부와 어긋나면 그 워커는 스카우트를 영영 못 받는다 — silver-autopilot 이 2026-05-07 등록 뒤
 * 7개월 넘게 빠져 있었다 (cycle 1876). tests: scripts/__tests__/scout-projects.test.mjs 가 등록부와 대조한다.
 */
export const PROJECTS = [
  {
    id: "playbook",
    repo: "kkyu92/playbook",
    name: "playbook",
    direction: `개인 비공개 지식 허브 + 프로젝트 관제탑 (Claude Code 하네스).
- Karpathy LLM Wiki 패턴 (raw-sources/, docs/solutions/, content/, INDEX.md)
- 허브-워커 복리 자동화 (워커 lesson/error dispatch → 허브 cross-update → ambient 배포)
- LLM 출력 검증 파이프라인 (MDX validation 루프, Zod schema, Gemini retry)
- JIT 의미 검색 (Xenova multilingual-e5-small, 로컬 임베딩)
- 드리프트 감지 (4-Level: 메모리 / 존재 / 작동 / 완전성)
- Next.js 16 + MDX + Tailwind + Vercel + GitHub Actions + Gemini
- Android AI 생태계 (신규 카테고리 android-ai, 2026-05-19 시드 10 entry)
관심: AI 에이전트 하네스, 지식 그래프, prompt engineering, 가드 테스트, 자동화 워크플로, Android AI 개발 (Gemini Nano, AICore, MediaPipe, ML Kit, Jetpack Compose AI, Genkit, on-device LLM 양자화, Android Studio AI, Firebase AI Logic)`,
  },
  {
    id: "moneyballscore",
    repo: "kkyu92/moneyballscore",
    name: "moneyballscore",
    direction: `KBO 야구 예측 워커 (playbook 의 1번 워커).
- 데이터 수집 파이프라인 (KBO 공식 사이트 scraper, 경기 정보)
- DB 기반 분석 엔진 (recent form, H2H, asOfDate 필터)
- Sentry 관측 + PII 스크러빙 + beforeSend 훅
- Telegram 알림 + 픽 로직
- Node.js + pnpm + Vitest
- 실 상용 워커 — playbook 에 lesson:/error dispatch 발생 소스
실행 환경: Vercel + Supabase + GitHub Actions self-hosted runner (home-mbp, macOS). 직접 운영하는 Linux 서버/컨테이너 없음
관심: 데이터 파이프라인, 관측 / silent 실패 방어, CI race condition, LLM 기반 분석, 시계열 데이터`,
  },
  {
    id: "blog-autopilot",
    repo: "kkyu92/blog-autopilot",
    name: "blog-autopilot",
    direction: `블로그 자동 발행 워커 (playbook 의 2번 워커). 2026-12 부터 중심이 네이버 블로그로 옮겨 감.
- 네이버 블로그 (주력, 2026-12-10~): 정책브리핑(korea.kr) 정책뉴스를 소재로 생활 경제·부동산 원고 생성 → 코드로 만든 카드 이미지 → 스마트에디터 ONE 을 Playwright 로 조작해 발행 (공식 글쓰기 API 없음). launchd 로 하루 4편, 목표는 애드포스트
- 구글 블로거 3곳 (AS 부동산 / TS 여행 / HS 건강): 매일 6편 자동 발행 유지 중이지만 AdSense 반복 반려·GSC 색인 0건 — 키워드·SEO 최적화가 병목이 아님
- Claude 로 원고 생성 + 문장 규칙(AI 말투 제거) + 자리표시 차단 가드, SQLite 발행 추적
실행 환경: 집 맥북 (GitHub Actions self-hosted runner + 사용자 LaunchAgent, 전용 Playwright 프로필). 직접 운영하는 Linux 서버 없음, 자체 도메인 메일 발송 없음
제약: 공개 저장소. 유료 외부 데이터 API(사용량 과금)는 결제가 사용자 결정 영역이라 무료 공식 API(네이버 데이터랩·검색광고 API 등)로 같은 일을 못 할 때만 후보. 소재는 검색어가 아니라 정책뉴스에서 나오므로 "키워드 소스 추가" 류는 맞지 않는다 (cycle 1996: Apify 한국 키워드 트렌드 API 기각)
관심: 네이버 블로그 운영·저품질 회피, Playwright 브라우저 자동화 안정성, 로그인 세션·토큰 만료 관리, 한국어 문장 품질, 카드 이미지 생성, 애드포스트`,
  },
  {
    id: "silver-autopilot",
    repo: "kkyu92/silver-autopilot",
    name: "silver-autopilot",
    direction: `노후·인생 사연 YouTube 영상 자동 제작 워커 (playbook 의 3번 워커, 단일 사용자 전용).
- 커뮤니티 7곳 Playwright 스크레이퍼 → 사연 선별 (공지/광고 필터)
- Claude API/CLI 로 7500자+ 대본·메타데이터 생성
- TTS (Google Cloud TTS / ElevenLabs) → Groq Whisper 자막 (시니어 대상 큰 자막)
- ffmpeg 합성 (배경 이미지 Cloudflare Workers AI + 음성 + 자막 burn-in) → 1920×1080 mp4
- 예정: 썸네일, YouTube 업로드, self-hosted cron
실행 환경: 로컬 macOS + SQLite(drizzle) + Next.js. 직접 운영하는 서버 없음
제약: 대본·음성·자막이 전부 한국어 — 한국어를 지원하지 않는 TTS·LLM 은 후보가 아니다. 대본 품질(7500자+ 한국어 장문)이 우선이라 로컬 소형 LLM 으로 바꾸는 제안은 맞지 않는다. 새 macOS 버전에서만 되는 기능은 실행 장비 OS 를 먼저 확인할 것 (cycle 1930: Kokoro TTS·로컬 추론 모델·macOS 27 전용 VM 스냅샷 3건 기각)
상태: 휴면 — 마지막 커밋 2026-05-13 (Phase 6 영상 합성까지). 썸네일·업로드 단계는 아직 stub 이라 "바로 적용" 할 곳이 없다. 재개 전까지는 관련도를 낮게 매길 것 (cycle 1996: upcast 업로드 CLI 기각)
관심: 스크레이핑 안정성, LLM 장문 대본 품질, TTS/자막 파이프라인, ffmpeg 영상 합성, YouTube API, 생성형 이미지`,
  },
];
