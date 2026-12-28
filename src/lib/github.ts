const GITHUB_TOKEN = process.env.GITHUB_TOKEN!;
const GITHUB_REPO = process.env.GITHUB_REPO || "kkyu92/playbook";

const API_BASE = `https://api.github.com/repos/${GITHUB_REPO}/contents`;

function headers() {
  return {
    Authorization: `Bearer ${GITHUB_TOKEN}`,
    Accept: "application/vnd.github.v3+json",
    "Content-Type": "application/json",
  };
}

/** GitHub contents API 실패 — 호출측이 상태 코드로 사용자 문구를 고를 수 있게 status 를 싣는다. */
export class GitHubFileError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = "GitHubFileError";
  }
}

/**
 * GitHub 호출 1번의 상한. 없으면 무응답 연결을 Node fetch 기본(헤더 대기 300s)·Vercel 함수 제한(300s)까지 붙잡아
 * 저장 버튼이 5분 동안 '저장 중' 으로 멈춘 뒤 504 텍스트를 받는다 (cycle 1980 실측: 응답 없는 서버에 20s 넘게 대기).
 * contents API 는 100KB 글도 보통 수 초 — 30s 는 정상 응답을 자르지 않으면서 함수 제한보다 한참 짧은 값.
 */
export const GITHUB_TIMEOUT_MS = 30_000;
export const GITHUB_TIMEOUT_STATUS = 504;

/** 상한을 건 fetch. 시간 초과는 상태 504 의 GitHubFileError 로 바꿔 호출측이 '결과 모름' 을 구분하게 한다. */
async function githubFetch(path: string, init: RequestInit = {}): Promise<Response> {
  try {
    return await fetch(`${API_BASE}/${path}`, { ...init, headers: headers(), signal: AbortSignal.timeout(GITHUB_TIMEOUT_MS) });
  } catch (err) {
    if (err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError")) {
      throw new GitHubFileError(`GitHub 응답 없음 (${GITHUB_TIMEOUT_MS / 1000}초 초과)`, GITHUB_TIMEOUT_STATUS);
    }
    throw err;
  }
}

/** 쓰기 요청이 시간 초과면 GitHub 에는 반영됐을 수도 있다 — 그냥 재시도하면 409·422 로 헷갈린다. */
export function writeTimedOut(err: unknown): boolean {
  return err instanceof GitHubFileError && err.status === GITHUB_TIMEOUT_STATUS;
}

/** 실패 응답 본문의 message — 502 HTML 처럼 JSON 이 아니면 res.json() 이 먼저 터져 상태 코드가 사라졌다 (cycle 1972). */
async function errorMessage(res: Response): Promise<string> {
  const body = await res.json().catch(() => null);
  return body && typeof body.message === "string" ? body.message : `HTTP ${res.status}`;
}

export async function getFileFromGitHub(
  path: string
): Promise<{ content: string; sha: string }> {
  const res = await githubFetch(path);
  if (!res.ok) {
    // 상태를 실어 보내야 호출측이 '없음(404)' 과 '못 읽음(401·403·5xx)' 을 가른다 (cycle 1972)
    throw new GitHubFileError(
      res.status === 404 ? "File not found" : `GitHub API error: ${res.status} ${await errorMessage(res)}`,
      res.status
    );
  }
  const data = await res.json();
  // 폴더 경로는 배열을 준다 — Buffer.from(undefined) TypeError 대신 파일 없음
  if (!data || typeof data.content !== "string") throw new GitHubFileError("File not found", 404);
  const content = Buffer.from(data.content, "base64").toString("utf-8");
  return { content, sha: data.sha };
}

export async function createFile(
  path: string,
  content: string,
  message: string
): Promise<{ sha: string }> {
  const res = await githubFetch(path, {
    method: "PUT",
    body: JSON.stringify({
      message,
      content: Buffer.from(content).toString("base64"),
    }),
  });
  if (!res.ok) {
    console.error("[GitHub] create failed:", await errorMessage(res));
    // sha 없이 이미 있는 경로에 PUT 하면 422 ("sha" wasn't supplied) — 같은 제목 재발행
    throw new GitHubFileError("파일 생성에 실패했습니다.", res.status);
  }
  const data = await res.json();
  return { sha: data.content.sha };
}

export async function updateFile(
  path: string,
  content: string,
  sha: string,
  message: string
): Promise<{ sha: string }> {
  const res = await githubFetch(path, {
    method: "PUT",
    body: JSON.stringify({
      message,
      content: Buffer.from(content).toString("base64"),
      sha,
    }),
  });
  if (!res.ok) {
    console.error("[GitHub] update failed:", await errorMessage(res));
    throw new GitHubFileError("파일 수정에 실패했습니다.", res.status);
  }
  const data = await res.json();
  return { sha: data.content.sha };
}

export async function deleteFile(
  path: string,
  sha: string,
  message: string
): Promise<void> {
  const res = await githubFetch(path, {
    method: "DELETE",
    body: JSON.stringify({ message, sha }),
  });
  if (!res.ok) {
    console.error("[GitHub] delete failed:", await errorMessage(res));
    throw new GitHubFileError("파일 삭제에 실패했습니다.", res.status);
  }
}
