import { NextRequest, NextResponse } from "next/server";
import { frontmatterSchema } from "@/lib/schema";
import { getFileFromGitHub, updateFile, deleteFile } from "@/lib/github";
import matter from "gray-matter";
import { readJsonObject } from "@/lib/request-body";
import { slugFromParams } from "@/lib/slug-params";

const badSlug = () => NextResponse.json({ error: "잘못된 글 경로입니다." }, { status: 400 });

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
    return NextResponse.json(
      { error: "엔트리를 찾을 수 없습니다." },
      { status: 404 }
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
    console.error("[Admin] 엔트리 삭제 실패:", (err as Error).message);
    return NextResponse.json(
      { error: "서버 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}
