import { NextRequest, NextResponse } from "next/server";
import { frontmatterSchema } from "@/lib/schema";
import { getFileFromGitHub, updateFile, deleteFile, GitHubFileError, writeTimedOut } from "@/lib/github";
import matter from "gray-matter";
import { readJsonObject } from "@/lib/request-body";
import { slugFromParams } from "@/lib/slug-params";
import { fieldErrorResponse } from "@/lib/frontmatter-check";

const badSlug = () => NextResponse.json({ error: "잘못된 글 경로입니다." }, { status: 400 });

// 화면을 연 뒤 다른 곳(자동 커밋·다른 탭)에서 파일이 바뀌면 GitHub 가 sha 불일치로 409 를 준다.
// 이전에는 500 '서버 오류' 로 보여 무엇을 해야 할지 알 수 없었다 (cycle 1907).
// GitHub 가 30초 안에 답하지 않으면 반영 여부를 모른다. '서버 오류' 로 보이면 바로 재시도해 409 를 받는다 (cycle 1980).
const conflict = (err: unknown) =>
  err instanceof GitHubFileError && err.status === 409
    ? NextResponse.json(
        { error: "다른 곳에서 이 글이 먼저 바뀌었습니다. 새로고침해 최신 내용을 불러온 뒤 다시 시도하세요." },
        { status: 409 }
      )
    : writeTimedOut(err)
      ? NextResponse.json(
          { error: "GitHub 응답이 늦어 반영됐는지 확인하지 못했습니다. 새로고침해 최신 상태를 확인한 뒤 다시 시도하세요." },
          { status: 504 }
        )
      : null;

// GET: 단일 엔트리 (GitHub에서 최신 + SHA)
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ slug: string[] }> }
) {
  const slug = slugFromParams((await params).slug);
  if (!slug) return badSlug();
  const filePath = `content/${slug}.mdx`;

  try {
    const { content, sha } = await getFileFromGitHub(filePath);
    const { data: frontmatter, content: body } = matter(content);
    return NextResponse.json({ frontmatter, content: body.trim(), sha });
  } catch (err) {
    console.error("[Admin] 엔트리 조회 실패:", (err as Error).message);
    // 토큰 만료(401)·한도(403)·GitHub 장애·네트워크 오류까지 404 '찾을 수 없음' 으로 보이면 글이 지워진 줄 안다 (cycle 1972)
    if (err instanceof GitHubFileError && err.status === 404) {
      return NextResponse.json({ error: "엔트리를 찾을 수 없습니다." }, { status: 404 });
    }
    const why = err instanceof GitHubFileError ? `GitHub 응답 ${err.status}` : "GitHub 연결 실패";
    return NextResponse.json(
      { error: `GitHub 에서 글을 불러오지 못했습니다 (${why}). 토큰·한도를 확인한 뒤 다시 시도하세요.` },
      { status: 502 }
    );
  }
}

// PUT: 엔트리 수정
export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ slug: string[] }> }
) {
  const slug = slugFromParams((await params).slug);
  if (!slug) return badSlug();
  const parsed = await readJsonObject(req);
  if (!parsed.ok) return parsed.response;
  const { frontmatter, content, sha } = parsed.body;
  if (typeof sha !== "string" || !sha) {
    return NextResponse.json({ error: "sha 가 필요합니다." }, { status: 400 });
  }

  // 100KB 크기 제한
  if (content && typeof content === "string" && content.length > 100_000) {
    return NextResponse.json(
      { error: "콘텐츠가 너무 큽니다 (최대 100KB)." },
      { status: 413 }
    );
  }

  const result = frontmatterSchema.safeParse(frontmatter);
  if (!result.success) {
    return NextResponse.json(
      { error: "프론트매터 검증 실패", details: result.error.flatten() },
      { status: 400 }
    );
  }

  const invalid = fieldErrorResponse(result.data, slug);
  if (invalid) return invalid;

  const filePath = `content/${slug}.mdx`;
  const mdxContent = matter.stringify(typeof content === "string" ? content : "", result.data);

  try {
    const updated = await updateFile(
      filePath,
      mdxContent,
      sha,
      `글 수정: ${result.data.title}`
    );
    return NextResponse.json({ ok: true, sha: updated.sha });
  } catch (err) {
    const res = conflict(err);
    if (res) return res;
    console.error("[Admin] 엔트리 수정 실패:", (err as Error).message);
    return NextResponse.json(
      { error: "서버 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}

// DELETE: 엔트리 삭제
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ slug: string[] }> }
) {
  const slug = slugFromParams((await params).slug);
  if (!slug) return badSlug();
  const parsed = await readJsonObject(req);
  if (!parsed.ok) return parsed.response;
  const { sha } = parsed.body;
  if (typeof sha !== "string" || !sha) {
    return NextResponse.json({ error: "sha 가 필요합니다." }, { status: 400 });
  }
  const filePath = `content/${slug}.mdx`;

  try {
    await deleteFile(filePath, sha, `글 삭제: ${slug}`);
    return NextResponse.json({ ok: true });
  } catch (err) {
    const res = conflict(err);
    if (res) return res;
    console.error("[Admin] 엔트리 삭제 실패:", (err as Error).message);
    return NextResponse.json(
      { error: "서버 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}
