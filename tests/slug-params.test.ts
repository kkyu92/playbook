import { describe, it, expect } from "vitest";
import { slugFromParams } from "@/lib/slug-params";

// cycle 1905: 관리자 '발행' 은 한글 제목을 파일명에 쓰는데, Next.js 가 catch-all 값을
// 퍼센트 인코딩된 채로 넘겨 /wiki/<한글 slug> 가 404 였다.
describe("slugFromParams", () => {
  it("퍼센트 인코딩된 한글 경로를 파일 slug 로 디코딩", () => {
    expect(
      slugFromParams(["agents", "%ED%95%9C%EA%B8%80-%ED%85%8C%EC%8A%A4%ED%8A%B8-%EA%B8%80"])
    ).toBe("agents/한글-테스트-글");
  });

  it("이미 디코딩된 값·영문 slug 는 그대로", () => {
    expect(slugFromParams(["agents", "한글-테스트-글"])).toBe("agents/한글-테스트-글");
    expect(slugFromParams(["context-engineering", "drift-detection-methodology"])).toBe(
      "context-engineering/drift-detection-methodology"
    );
  });

  it("디코딩 뒤 content/ 밖을 가리키는 값은 null", () => {
    expect(slugFromParams(["agents", "%2E%2E%2Fsrc%2Fx"])).toBeNull();
    expect(slugFromParams(["..", "x"])).toBeNull();
    expect(slugFromParams(["agents", "a%5Cb"])).toBeNull();
  });

  it("잘못된 % 표기·빈 경로는 null (예외 X)", () => {
    expect(slugFromParams(["agents", "%E0%A4%A"])).toBeNull();
    expect(slugFromParams([])).toBeNull();
    expect(slugFromParams(["agents", ""])).toBeNull();
  });
});
