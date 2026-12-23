export interface ProjectConfig {
  name: string;
  repo: string; // owner/repo
  url: string; // production URL
  description: string;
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
    description: "키워드 트렌드 기반 블로그 자동화 (6 niches, Claude API + Blogger v3)",
  },
  {
    name: "Silver Autopilot",
    repo: "kkyu92/silver-autopilot",
    url: "https://github.com/kkyu92/silver-autopilot",
    description: "시니어 대상 이야기 YouTube 자동 제작 (대본 생성 → 영상 제작 → 업로드)",
  },
];
