/** 허용하지 않은 인자 목록. `--` 는 `pnpm run x -- --dry-run` 이 그대로 넘기므로 무시한다. */
export function findUnknownArgs(args, { flags = [], positional = false } = {}) {
  return args.filter((a) => a !== "--" && !flags.includes(a) && !(positional && !a.startsWith("-")));
}

/**
 * 스크립트 맨 앞에서 호출. --help 면 사용법만 출력하고, 모르는 인자가 있으면 아무것도 하지 않고 exit 1.
 *
 * 배경: 인자를 includes("--dry-run") 로만 보면 --help 나 오타(--dryrun) 가 "실제 실행" 이 된다.
 * backfill-bidirectional --help 가 900여 개 글을 다시 쓴 사고 (cycle 1756).
 */
export function checkArgs({ usage, ...spec }) {
  const args = process.argv.slice(2);
  if (args.includes("--help") || args.includes("-h")) {
    console.log(`사용: ${usage}`);
    process.exit(0);
  }
  const unknown = findUnknownArgs(args, spec);
  if (unknown.length > 0) {
    console.error(`❌ 알 수 없는 인자: ${unknown.join(" ")}\n사용: ${usage}`);
    process.exit(1);
  }
}
