import registry from "../../workers.config.json";

export interface ProjectConfig {
  name: string;
  repo: string; // owner/repo
  url: string; // production URL
  description: string;
}

type RegistryWorker = { repo: string; status?: string; status_note?: string };

// 휴면 여부는 등록부(workers.config.json) 한 곳에서만 정한다 — 여기 따로 적으면 또 어긋난다 (cycle 2000:
// silver 휴면이 등록부에만 있고 관제탑엔 활성처럼 보였다).
export function registryStatus(repo: string): { status?: string; note?: string } {
  const w = (Object.values(registry.workers) as RegistryWorker[]).find((x) => x.repo === repo);
  return { status: w?.status, note: w?.status_note };
}

// 관제탑(/projects) 목록. 워커 등록부는 workers.config.json 이고 이 목록은 화면용 표시값만 더한다.
// 등록부와 어긋나면 그 워커는 관제탑에 영영 안 보인다 — silver-autopilot 이 2026-05-07 등록 뒤
// 7개월 넘게 빠져 있었다 (cycle 1877). tests/projects-config.test.ts 가 등록부와 대조한다.
export const PROJECTS: ProjectConfig[] = [
  {
    name: "MoneyBall",
    repo: "kkyu92/moneyballscore",
    url: "https://moneyballscore.vercel.app",
    description: "KBO 세이버메트릭스 승부예측 엔진",
  },
  {
    name: "Blog Autopilot",
    repo: "kkyu92/blog-autopilot",
    url: "https://github.com/kkyu92/blog-autopilot",
    description: "네이버 블로그 자동 발행 (정책뉴스 → 생활 경제·부동산 원고 → 카드 이미지 → 스마트에디터), 구글 블로거 3곳은 유지만",
  },
  {
    name: "Silver Autopilot",
    repo: "kkyu92/silver-autopilot",
    url: "https://github.com/kkyu92/silver-autopilot",
    description: "시니어 대상 이야기 YouTube 자동 제작 (대본 생성 → 영상 제작 → 업로드)",
  },
];
