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

interface Deployment {
  environment: string;
  state: string;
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
  deployments: Deployment[];
  repoInfo: {
    defaultBranch: string;
    updatedAt: string;
    openIssues: number;
    language: string;
  } | null;
  error: string | null;
}

const GITHUB_TOKEN = process.env.GITHUB_TOKEN;

async function githubFetch(endpoint: string) {
  if (!GITHUB_TOKEN) return null;

  try {
    const res = await fetch(`https://api.github.com${endpoint}`, {
      headers: {
        Authorization: `Bearer ${GITHUB_TOKEN}`,
        Accept: "application/vnd.github+json",
      },
      next: { revalidate: 300 }, // ISR 5분
    });

    if (!res.ok) return null;
    return res.json();
  } catch (err) {
    console.warn(
      `[github-projects] fetch ${endpoint} failed:`,
      err instanceof Error ? err.message : err
    );
    return null;
  }
}

export async function getProjectStatus(
  project: ProjectConfig
): Promise<ProjectStatus> {
  const { repo } = project;

  const [repoData, commitsData, prsData, runsData, deploymentsData] =
    await Promise.all([
      githubFetch(`/repos/${repo}`),
      githubFetch(`/repos/${repo}/commits?per_page=5`),
      githubFetch(`/repos/${repo}/pulls?state=all&per_page=5&sort=updated&direction=desc`),
      githubFetch(`/repos/${repo}/actions/runs?per_page=30`),
      githubFetch(`/repos/${repo}/deployments?per_page=3`),
    ]);

  const commits: Commit[] = (commitsData ?? []).map(
    (c: Record<string, unknown>) => ({
      sha: (c.sha as string).slice(0, 7),
      message: ((c.commit as Record<string, unknown>)?.message as string)
        ?.split("\n")[0]
        ?.slice(0, 80),
      author:
        (c.author as Record<string, unknown>)?.login ??
        ((c.commit as Record<string, unknown>)?.author as Record<string, unknown>)?.name ??
        "unknown",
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

  const deployments: Deployment[] = (deploymentsData ?? []).map(
    (d: Record<string, unknown>) => ({
      environment: d.environment as string,
      state: (d.statuses_url ? "active" : "unknown") as string,
      url: d.url as string,
      createdAt: d.created_at as string,
    })
  );

  const repoInfo = repoData
    ? {
        defaultBranch: repoData.default_branch,
        updatedAt: repoData.updated_at,
        openIssues: repoData.open_issues_count,
        language: repoData.language ?? "Unknown",
      }
    : null;

  return {
    project,
    commits,
    pullRequests,
    ciRuns,
    stalledWorkflows,
    deployments,
    repoInfo,
    error: !GITHUB_TOKEN ? "GITHUB_TOKEN 미설정" : null,
  };
}
