import type { ProjectConfig } from "@/config/projects";
import { findStalledWorkflows, type StalledWorkflow } from "@/lib/stalled-workflows";

interface Commit {
  sha: string;
  message: string;
  author: string;
  date: string;
}

interface PullRequest {
  number: number;
  title: string;
  state: string;
  author: string;
  url: string;
  updatedAt: string;
}

interface WorkflowRun {
  name: string;
  status: string;
  conclusion: string | null;
  url: string;
  createdAt: string;
}

export interface ProjectStatus {
  project: ProjectConfig;
  commits: Commit[];
  pullRequests: PullRequest[];
  ciRuns: WorkflowRun[];
  // 최근 실행이 전부 취소·장기 대기인 워크플로 (러너 없음 등, cycle 1887)
  stalledWorkflows: StalledWorkflow[];
  // 저장소는 읽혔지만 실패한 목록 (예: "CI (403)") — 빈 목록과 조회 실패를 구분 (cycle 1971)
  failedSections: string[];
  repoInfo: {
    defaultBranch: string;
    updatedAt: string;
    openIssues: number;
    language: string;
  } | null;
  error: string | null;
}

const GITHUB_TOKEN = process.env.GITHUB_TOKEN;

/** 카드 1장 조회 상한. 실패는 카드에 '못 읽음' 으로 표시되므로 길게 기다릴 이유가 없다. */
export const PROJECTS_FETCH_TIMEOUT_MS = 10_000;

type FetchResult = { data: unknown; failure: string | null };

// 실패를 null 로 뭉개면 관제탑 카드가 안내 없이 빈 칸이 된다 (토큰 만료 401·저장소 이름 오타 404·한도 403).
// 실패 사유를 함께 돌려줘 화면이 "없음" 과 "못 읽음" 을 구분하게 한다 (cycle 1971)
async function githubFetch(endpoint: string): Promise<FetchResult> {
  try {
    const res = await fetch(`https://api.github.com${endpoint}`, {
      headers: {
        Authorization: `Bearer ${GITHUB_TOKEN}`,
        Accept: "application/vnd.github+json",
      },
      next: { revalidate: 300 }, // ISR 5분
      // 상한이 없으면 무응답 1건이 관제탑 페이지 렌더를 Vercel 함수 제한(300s)까지 붙잡는다 (cycle 1980, lib/github.ts 와 같은 결함)
      signal: AbortSignal.timeout(PROJECTS_FETCH_TIMEOUT_MS),
    });

    if (!res.ok) return { data: null, failure: String(res.status) };
    return { data: await res.json(), failure: null };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.warn(`[github-projects] fetch ${endpoint} failed:`, message);
    return { data: null, failure: message };
  }
}

const EMPTY = {
  commits: [],
  pullRequests: [],
  ciRuns: [],
  stalledWorkflows: [],
  failedSections: [],
  repoInfo: null,
};

export async function getProjectStatus(
  project: ProjectConfig
): Promise<ProjectStatus> {
  const { repo } = project;
  if (!GITHUB_TOKEN) return { project, ...EMPTY, error: "GITHUB_TOKEN 미설정" };

  const [repoRes, commitsRes, prsRes, runsRes] = await Promise.all([
    githubFetch(`/repos/${repo}`),
    githubFetch(`/repos/${repo}/commits?per_page=5`),
    githubFetch(`/repos/${repo}/pulls?state=all&per_page=5&sort=updated&direction=desc`),
    githubFetch(`/repos/${repo}/actions/runs?per_page=30`),
  ]);

  if (repoRes.failure) {
    return {
      project,
      ...EMPTY,
      error: `저장소 조회 실패 (${repoRes.failure}) — 저장소 이름과 GITHUB_TOKEN 권한·만료를 확인하세요`,
    };
  }

  const failedSections = (
    [
      ["커밋", commitsRes],
      ["PR", prsRes],
      ["CI", runsRes],
    ] as const
  )
    .filter(([, r]) => r.failure)
    .map(([label, r]) => `${label} (${r.failure})`);

  const repoData = repoRes.data as {
    default_branch: string;
    updated_at: string;
    open_issues_count: number;
    language: string | null;
  };
  const commitsData = commitsRes.data as Record<string, unknown>[] | null;
  const prsData = prsRes.data as Record<string, unknown>[] | null;
  const runsData = runsRes.data;

  const commits: Commit[] = (commitsData ?? []).map(
    (c: Record<string, unknown>) => ({
      sha: (c.sha as string).slice(0, 7),
      message: ((c.commit as Record<string, unknown>)?.message as string)
        ?.split("\n")[0]
        ?.slice(0, 80),
      author: String(
        (c.author as Record<string, unknown>)?.login ??
          ((c.commit as Record<string, unknown>)?.author as Record<string, unknown>)?.name ??
          "unknown"
      ),
      date: ((c.commit as Record<string, unknown>)?.author as Record<string, unknown>)
        ?.date as string,
    })
  );

  const pullRequests: PullRequest[] = (prsData ?? []).map(
    (pr: Record<string, unknown>) => ({
      number: pr.number as number,
      title: ((pr.title as string) ?? "").slice(0, 80),
      // API 는 머지된 PR 도 state=closed 로 준다
      state: pr.merged_at ? "merged" : (pr.state as string),
      author: (pr.user as Record<string, unknown>)?.login as string,
      url: pr.html_url as string,
      updatedAt: pr.updated_at as string,
    })
  );

  const workflowRuns = ((runsData as Record<string, unknown>)?.workflow_runs ?? []) as Record<string, unknown>[];
  // 30건을 받아 멈춘 워크플로 판정에 쓰고, 화면 목록은 앞 5건만 (하루 1회 실행이 다른 워크플로에 묻히지 않게)
  const allRuns: WorkflowRun[] = workflowRuns
    .map((run: Record<string, unknown>) => ({
      name: run.name as string,
      status: run.status as string,
      conclusion: run.conclusion as string | null,
      url: run.html_url as string,
      createdAt: run.created_at as string,
    }));
  const ciRuns = allRuns.slice(0, 5);
  const stalledWorkflows = findStalledWorkflows(allRuns);

  const repoInfo = {
    defaultBranch: repoData.default_branch,
    updatedAt: repoData.updated_at,
    // open_issues_count 는 열린 PR 도 포함한다
    openIssues: repoData.open_issues_count,
    language: repoData.language ?? "Unknown",
  };

  return {
    project,
    commits,
    pullRequests,
    ciRuns,
    stalledWorkflows,
    failedSections,
    repoInfo,
    error: null,
  };
}
