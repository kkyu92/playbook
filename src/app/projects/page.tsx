import { Header } from "@/components/header";
import { PROJECTS, registryStatus } from "@/config/projects";
import { getProjectStatus, type ProjectStatus } from "@/lib/github-projects";
import { runBadge } from "@/lib/stalled-workflows";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Projects",
  description: "프로젝트 관제탑 — 워커 프로젝트들의 실시간 상태",
};

function timeAgo(dateStr: string): string {
  const now = Date.now();
  const date = new Date(dateStr).getTime();
  const diff = Math.floor((now - date) / 1000);
  if (diff < 60) return `${diff}초 전`;
  if (diff < 3600) return `${Math.floor(diff / 60)}분 전`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}시간 전`;
  return `${Math.floor(diff / 86400)}일 전`;
}

const TONE_CLASS = {
  success: "text-success",
  error: "text-error",
  warning: "text-warning",
  muted: "text-muted",
} as const;

function CIBadge({ status, conclusion }: { status: string; conclusion: string | null }) {
  const { label, tone } = runBadge({ status, conclusion });
  return <span className={TONE_CLASS[tone]}>{label}</span>;
}

function ProjectCard({ status }: { status: ProjectStatus }) {
  const { project, commits, pullRequests, ciRuns, stalledWorkflows, failedSections, repoInfo, error } = status;
  const dormant = registryStatus(project.repo).status === "dormant";

  if (error) {
    return (
      <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-6">
        <h2 className="text-xl font-bold text-[var(--text)]">{project.name}</h2>
        <p className="mt-2 text-[var(--muted)]">{error}</p>
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-[var(--text)]">
            {project.name}
            {dormant && (
              <span
                title={registryStatus(project.repo).note}
                className="ml-2 rounded border border-[var(--border)] px-1.5 py-0.5 align-middle text-xs font-normal text-[var(--muted)]"
              >
                휴면
              </span>
            )}
          </h2>
          <p className="text-sm text-[var(--muted)]">{project.description}</p>
        </div>
        <div className="flex shrink-0 gap-2">
          <a
            href={project.url}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-md bg-[var(--accent)] px-3 py-1.5 text-sm font-medium text-on-accent hover:opacity-90"
          >
            사이트
          </a>
          <a
            href={`https://github.com/${project.repo}`}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-md border border-[var(--border)] px-3 py-1.5 text-sm text-[var(--muted)] hover:bg-[var(--surface-hover)]"
          >
            GitHub
          </a>
        </div>
      </div>

      {/* Repo Info */}
      {repoInfo && (
        <div className="flex gap-4 text-sm text-[var(--muted)]">
          <span>{repoInfo.language}</span>
          <span>열린 이슈·PR {repoInfo.openIssues}개</span>
          <span>업데이트 {timeAgo(repoInfo.updatedAt)}</span>
        </div>
      )}

      {/* 빈 목록과 조회 실패 구분 — 실패한 목록은 아래에서 통째로 빠지므로 여기서 알린다 */}
      {failedSections.length > 0 && (
        <p className="text-sm text-warning">
          ⚠ 일부 조회 실패: {failedSections.join(", ")} — 잠시 뒤 다시 확인하세요.
        </p>
      )}

      {/* 러너에 한 번도 잡히지 않은 워크플로 — dispatch 성공(204)만으로는 안 보이는 정지 */}
      {stalledWorkflows.length > 0 && (
        <div className="rounded-md border border-[var(--border)] px-3 py-2 text-sm">
          {stalledWorkflows.map((w) => (
            <p key={w.name} className="text-error">
              ⚠ {w.name} — 최근 {w.notExecuted}회 실행되지 않음 (취소·장기 대기, 마지막 {timeAgo(w.lastCreatedAt)}).
              러너 연결을 확인하세요.
            </p>
          ))}
        </div>
      )}

      {/* CI Status */}
      {ciRuns.length > 0 && (
        <div>
          <h3 className="text-sm font-semibold text-[var(--muted)] mb-2">CI/CD</h3>
          <div className="space-y-1">
            {ciRuns.slice(0, 3).map((run, i) => (
              <div key={i} className="flex items-center justify-between text-sm">
                <div className="flex items-center gap-2">
                  <CIBadge status={run.status} conclusion={run.conclusion} />
                  <a
                    href={run.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[var(--text)] hover:underline truncate max-w-[300px]"
                  >
                    {run.name}
                  </a>
                </div>
                <span className="text-[var(--muted)]">{timeAgo(run.createdAt)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Recent Commits */}
      {commits.length > 0 && (
        <div>
          <h3 className="text-sm font-semibold text-[var(--muted)] mb-2">최근 커밋</h3>
          <div className="space-y-1">
            {commits.map((commit, i) => (
              <div key={i} className="flex items-center justify-between text-sm">
                <div className="flex items-center gap-2 min-w-0">
                  <code className="text-[var(--accent)] shrink-0">{commit.sha}</code>
                  <span className="text-[var(--text)] truncate">{commit.message}</span>
                </div>
                <span className="text-[var(--muted)] shrink-0 ml-2">{timeAgo(commit.date)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Pull Requests */}
      {pullRequests.length > 0 && (
        <div>
          <h3 className="text-sm font-semibold text-[var(--muted)] mb-2">PR</h3>
          <div className="space-y-1">
            {pullRequests.slice(0, 3).map((pr) => (
              <div key={pr.number} className="flex items-center justify-between text-sm">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={
                      pr.state === "open"
                        ? "text-success"
                        : pr.state === "closed"
                          ? "text-error"
                          : "text-info"
                    }
                  >
                    #{pr.number}
                  </span>
                  <a
                    href={pr.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[var(--text)] hover:underline truncate"
                  >
                    {pr.title}
                  </a>
                </div>
                <span className="text-[var(--muted)] shrink-0 ml-2">{timeAgo(pr.updatedAt)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Production Link */}
      <div className="pt-2 border-t border-[var(--border)]">
        <a
          href={project.url}
          target="_blank"
          rel="noopener noreferrer"
          className="text-sm text-[var(--accent)] hover:underline"
        >
          {project.url} →
        </a>
      </div>
    </div>
  );
}

export default async function ProjectsPage() {
  const statuses: ProjectStatus[] = await Promise.all(
    PROJECTS.map((p) => getProjectStatus(p))
  );

  return (
    <>
      <Header />
      <main className="mx-auto max-w-4xl px-4 py-8">
        <div className="mb-8">
          <h1 className="text-2xl font-bold text-[var(--text)]">프로젝트 관제탑</h1>
          <p className="mt-1 text-sm text-[var(--muted)]">
            워커 프로젝트들의 실시간 상태. 5분마다 갱신.
          </p>
        </div>

        {statuses.length === 0 ? (
          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-8 text-center">
            <p className="text-[var(--muted)]">
              프로젝트를 추가하세요. src/config/projects.ts에서 설정.
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            {statuses.map((status) => (
              <ProjectCard key={status.project.repo} status={status} />
            ))}
          </div>
        )}
      </main>
    </>
  );
}
