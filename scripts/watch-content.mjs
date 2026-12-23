import { watch } from "chokidar";
import { execSync } from "child_process";
import path from "path";
import { probeNativeWatch } from "./lib/native-watch-probe.mjs";

const CONTENT_DIR = path.join(process.cwd(), "content");

console.log("👁️  Watching content/ for changes...");

// Generate once on start
try {
  execSync("node scripts/generate-content-manifest.mjs", { stdio: "inherit" });
} catch (err) {
  console.warn("[watch-content] initial manifest generation failed (non-fatal — will retry on next change):", err);
}

// 폴더 감시가 이벤트를 못 받는 환경이면 polling 으로 바꾼다 (cycle 1883).
// CHOKIDAR_USEPOLLING 이 지정돼 있으면 chokidar 가 그 값을 따르므로 점검하지 않는다.
const forced = process.env.CHOKIDAR_USEPOLLING !== undefined;
const nativeOk = forced ? true : await probeNativeWatch();
if (!nativeOk) {
  console.warn(
    "[watch-content] 이 환경에서 폴더 감시(fs.watch)가 이벤트를 받지 못함 → polling(1초)으로 감시합니다."
  );
}

const watcher = watch(CONTENT_DIR, {
  ignoreInitial: true,
  awaitWriteFinish: { stabilityThreshold: 300 },
  ...(nativeOk ? {} : { usePolling: true, interval: 1000 }),
});

let debounceTimer = null;

function regenerate() {
  try {
    execSync("node scripts/generate-content-manifest.mjs", { stdio: "inherit" });
  } catch {
    // Errors are printed by the script itself
  }
}

watcher.on("all", (event, filePath) => {
  if (!filePath.endsWith(".mdx")) return;
  console.log(`\n📝 ${event}: ${path.relative(process.cwd(), filePath)}`);
  clearTimeout(debounceTimer);
  debounceTimer = setTimeout(regenerate, 500);
});
