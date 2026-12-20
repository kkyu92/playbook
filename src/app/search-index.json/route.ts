import { getManifest } from "@/lib/content";
import { toSearchEntries } from "@/lib/search-entries";

// 빌드 시 한 번 만들어 정적 파일로 서빙. 검색창을 처음 열 때만 받아 온다 (cycle 1837).
// 이전에는 root layout 이 809편 목록(≈408KB)을 모든 페이지 RSC 에 실어 글 수에 비례해 페이지가 무거워졌다.
export const dynamic = "force-static";

export function GET() {
  return Response.json(toSearchEntries(getManifest().entries));
}
