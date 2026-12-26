import fs from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * 이 모듈이 `node <파일>` 로 직접 실행됐는지. 사용: `if (isMain(import.meta.url)) main();`
 *
 * `import.meta.url === \`file://${process.argv[1]}\`` 문자열 비교는 두 경우에 거짓이 된다.
 * - 경로에 공백·한글: import.meta.url 은 %20 처럼 인코딩, argv[1] 은 그대로
 * - 심볼릭 링크 경로: import.meta.url 은 실제 경로, argv[1] 은 링크 경로 (macOS /var → /private/var)
 * 그러면 CLI 가 아무것도 안 하고 exit 0 — 성공처럼 보인다. resolve-rebase-conflicts 가 batch-push 복사본에서
 * 이렇게 멈췄고 (cycle 1800), 같은 비교가 generate-lesson·coverage-analyzer 에 남아 있었다 (cycle 1943).
 */
export function isMain(metaUrl, argv1 = process.argv[1]) {
  if (!argv1) return false;
  try {
    return fs.realpathSync(argv1) === fs.realpathSync(fileURLToPath(metaUrl));
  } catch {
    return false;
  }
}
