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
    direction: `키워드 트렌드 기반 블로그 자동화 워커 (playbook 의 2번 워커).
- 트렌드 수집 파이프라인 (Google Trends + 4-source AS aggregator: 부동산뉴스 / 정책브리핑 / 청약Home)
- Claude API 기반 콘텐츠 생성 (6 niches, 300+ 단어, 자연 SEO)
- SQLite 발행 추적 + semantic dedup (Xenova multilingual-e5-small 로컬 임베딩)
- Blogger API v3 자동 발행 (8 슬롯/일, OAuth 토큰 관리)
- Next.js 15 + better-sqlite3 + GitHub Actions self-hosted runner (home-mbp)
- 실 상용 워커 — Phase 1 운영 중 (2026-04-27 첫 풀 발행 9건 cover)
실행 환경: GitHub Actions self-hosted runner (home-mbp, macOS) + 로컬 SQLite. 직접 운영하는 Linux 서버 없음, 자체 도메인 메일 발송 없음 (발행은 Blogger API)
관심: 키워드 트렌드 분석, semantic dedup, 자동 콘텐츠 파이프라인, self-hosted runner, OAuth 토큰 만료 관리, 4-source aggregation`,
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
관심: 스크레이핑 안정성, LLM 장문 대본 품질, TTS/자막 파이프라인, ffmpeg 영상 합성, YouTube API, 생성형 이미지`,
  },
];
