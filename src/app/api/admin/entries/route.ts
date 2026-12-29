import { NextRequest, NextResponse } from "next/server";
import { getFullManifest } from "@/lib/content";
import { frontmatterSchema } from "@/lib/schema";
import { createFile, GitHubFileError, writeTimedOut } from "@/lib/github";
import { slugFromTitle } from "@/lib/entry-slug";
import matter from "gray-matter";
import { readJsonObject } from "@/lib/request-body";
import { fieldErrorResponse } from "@/lib/frontmatter-check";

// GET: 전체 엔트리 목록
export async function GET() {
  const manifest = getFullManifest();
  return NextResponse.json(manifest.entries);
}

// POST: 새 엔트리 생성
export async function POST(req: NextRequest) {
  const parsed = await readJsonObject(req);
  if (!parsed.ok) return parsed.response;
  const { frontmatter, content } = parsed.body;

  // 100KB 크기 제한
  if (content && typeof content === "string" && content.length > 100_000) {
    return NextResponse.json(
      { error: "콘텐츠가 너무 큽니다 (최대 100KB)." },
      { status: 413 }
    );
  }

  // Validate frontmatter
  const result = frontmatterSchema.safeParse(frontmatter);
  if (!result.success) {
    return NextResponse.json(
      { error: "프론트매터 검증 실패", details: result.error.flatten() },
      { status: 400 }
    );
  }

  const fm = result.data;
  const slug = slugFromTitle(fm.title);
  if (!slug) {
    return NextResponse.json(
      { error: "제목에 글자나 숫자가 없어 파일 이름을 만들 수 없습니다." },
      { status: 400 }
    );
  }
  const invalid = fieldErrorResponse(fm, `${fm.category}/${slug}`);
  if (invalid) return invalid;

  const exists = () =>
    NextResponse.json(
      { error: `같은 이름의 글이 이미 있습니다 (${fm.category}/${slug}). 제목을 바꿔 주세요.` },
      { status: 409 }
    );
  if (getFullManifest().entries.some((e) => e.slug === `${fm.category}/${slug}`)) return exists();

  const filePath = `content/${fm.category}/${slug}.mdx`;
  const mdxContent = matter.stringify(typeof content === "string" ? content : "", fm);

  try {
    await createFile(filePath, mdxContent, `글 추가: ${fm.title}`);
    return NextResponse.json({ ok: true, slug: `${fm.category}/${slug}` });
  } catch (err) {
    // manifest 는 빌드 시점 기준이라 그 뒤 발행한 글은 GitHub 422 로만 드러난다
    if (err instanceof GitHubFileError && err.status === 422) return exists();
    // 시간 초과면 GitHub 에 이미 만들어졌을 수 있다 — 재시도하면 422 '같은 이름' 이 나오므로 확인부터 안내 (cycle 1980)
    if (writeTimedOut(err)) {
      return NextResponse.json(
        { error: `GitHub 응답이 늦어 생성됐는지 확인하지 못했습니다. GitHub 의 ${filePath} 를 확인한 뒤 다시 시도하세요.` },
        { status: 504 }
      );
    }
    console.error("[Admin] 엔트리 생성 실패:", (err as Error).message);
    return NextResponse.json(
      { error: "서버 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}
