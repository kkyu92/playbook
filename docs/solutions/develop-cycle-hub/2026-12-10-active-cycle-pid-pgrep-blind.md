---
title: "active-cycle PID 오박제 — Claude Bash 안 pgrep -P blind → caffeinate PID 박제"
date: "2026-12-10"
category: develop-cycle-hub
recurrence: 2
status: fixed
---

# active-cycle PID 오박제 — pgrep blind

## 문제

zero-touch fire 첫 step 에서 `~/.develop-cycle-hub/active-cycle` 2번째 줄에 claude TUI PID 를 박제해야
watch.sh 가 `kill -0` / CPU idle / hang kill 을 올바른 프로세스에 적용한다. 두 사이클 연속 엉뚱한 PID 가 박제됨:

| cycle | 박제된 PID | 실제 정체 |
|---|---|---|
| 1625 | 2390 | 8일 된 다른 claude 세션 (`pgrep -f` 가장 오래된 매칭) |
| 1634 | 69413 | 이 claude 의 자식 `caffeinate -i claude --dangerously-skip-permissions` |

cycle 1625 수정 (tmux pane 자식 트리 우선 탐색) 이 실제로는 한 번도 동작하지 않았다.

## 원인

1. **Claude Code Bash tool 안에서 `pgrep -P <pid>` 가 rc=1 빈 결과** — 같은 순간 `ps -axo pid=,ppid=` 로는
   pane(8307) 의 자식 claude(69412) 가 보인다. pane 탐색 분기 전체가 silent skip.
2. fallback `pgrep -nf "claude.*--dangerously-skip-permissions"` 는 args 매칭이라 `caffeinate -i claude ...`
   도 걸린다. `-n` (newest) 이면 claude 가 띄운 caffeinate 자식이 선택됨.
3. 스니펫이 가정한 구조 (pane → caffeinate → claude) 와 실제 구조 (pane → claude → caffeinate) 가 반대.

## 영향

- watch.sh idle 판정이 caffeinate CPU (≈0) 기준 → CYCLE_SOFT 45m 이후 **정상 진행 중 사이클 오판 kill** 가능
- hang kill 시 caffeinate 만 죽고 실제 claude 는 생존 → hang 미해소 + orphan TIMEOUT JSON
- 1625 형태 (다른 세션 PID) 면 무관한 세션을 kill

## 대응

SKILL.md ACTIVE 박제 스니펫에서 pgrep 제거:

1. 1순위: `$$` 조상 체인을 `ps -o ppid=` 로 올라가며 `comm` 이 `claude` 인 첫 프로세스 (지금 명령을 실행 중인 claude 그 자체 — 다른 세션 혼동 불가)
2. 2순위: `ps -axo pid=,ppid=,comm=` + awk 로 pane 직계 자식 중 comm=claude
3. 박제 후 `ps -o pid=,comm=` 검증 출력 — comm 이 claude 가 아니면 오박제

smoke: 두 경로 모두 69412 (실 claude) 반환 확인.

## 교훈

- "고쳤다" 는 수정 커밋이 아니라 **수정된 분기가 실제로 실행되는지** 로 판정. fallback 체인은 앞 분기가
  silent 실패해도 그럴듯한 값을 내므로 결함이 가려진다 → 박제 직후 결과 검증 출력을 강제할 것.
- sandbox/tool 환경의 프로세스 조회는 `pgrep` 보다 `ps` 가 신뢰성 높음 (macOS, Claude Bash tool 기준).
