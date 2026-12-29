import fs from "fs";
import os from "os";
import path from "path";

/**
 * 이 환경에서 폴더 감시(fs.watch → macOS 는 FSEvents)가 실제로 이벤트를 받는지 확인한다.
 * 임시 폴더에 파일 하나를 써 보고 timeoutMs 안에 이벤트가 오면 true.
 *
 * 왜: 2026-12-24 cycle 1883 실측 — 이 장비에서 fs.watch 폴더 감시가 이벤트 0 건
 * (chokidar·fs.watch recursive/flat 모두, kqueue 파일 감시·polling 은 정상).
 * 그러면 watch-content 가 "Watching..." 만 찍고 manifest 를 다시 만들지 않는다 — 실패 표시 없음.
 */
export function probeNativeWatch({ timeoutMs = 2000, baseDir = os.tmpdir() } = {}) {
  return new Promise((resolve) => {
    let dir;
    try {
      dir = fs.mkdtempSync(path.join(baseDir, "watch-probe-"));
    } catch {
      resolve(false);
      return;
    }
    let watcher = null;
    let done = false;
    // finish 가 fs.watch 동기 예외 경로에서 writer 가 만들어지기 전에 불린다 — const 로 아래에서 선언하면
    // TDZ ReferenceError 로 Promise 가 reject 되고 임시 폴더가 남는다 (cycle 2005).
    let timer = null;
    let writer = null;
    const finish = (ok) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      clearInterval(writer);
      try { watcher?.close(); } catch {}
      fs.rmSync(dir, { recursive: true, force: true });
      resolve(ok);
    };
    timer = setTimeout(() => finish(false), timeoutMs);
    try {
      watcher = fs.watch(dir, () => finish(true));
      watcher.on("error", () => finish(false));
    } catch {
      finish(false);
      return;
    }
    // 감시 등록 직후 쓴 이벤트를 놓치는 구현이 있어 주기적으로 다시 쓴다.
    let i = 0;
    writer = setInterval(() => {
      try { fs.writeFileSync(path.join(dir, `p${i++}.txt`), "x"); } catch {}
    }, 100);
  });
}
