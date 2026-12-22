# [develop-cycle-hub] 스킬 문서가 이 환경에 없는 스킬을 불러 단계가 통째로 빠짐

**날짜**: 2026-12-23
**발생 파일**: `~/.claude-personal/skills/handoff/SKILL.md` (git 밖 전역 스킬)
**관련 PR/커밋**: cycle 1858 (스킬 파일은 git 밖이라 커밋 없음)
**재발 여부**: 2nd 재발 — 1st 는 cycle 1774 SE #511 (`develop-cycle-hub` chain 표가 `~/.claude/skills` 에만 있는 `/investigate` `/health` 등 8개를 불러 1752~1773 의 20 사이클이 "스킬 미호출")

## 문제

`/handoff save` 의 Step 2 가 `Skill checkpoint` 로 저장 본체를 넘긴다. gstack 1.109 는 `/checkpoint` 를 `context-save`/`context-restore` 로 바꿨고, 그 둘도 `~/.claude-personal/skills/` 에 링크돼 있지 않아 스킬 목록에 없다. save 는 체크포인트 md 없이 끝나고 Step 3 의 `ls -t *.md | head -1` 은 **옛 체크포인트 옆에** fingerprint 를 덮어쓴다. 오류 메시지는 없다.

load 는 "스킬 호출 실패 시 직접 읽기" 폴백이 있어 겉으로는 돌았다 — 그래서 save 쪽 결함이 안 보였다. 마지막 체크포인트는 2026-12-09.

## 원인

1. 스킬 문서가 다른 스킬의 **이름**에 기대고, 그 이름이 상위 도구(gstack) 업그레이드로 바뀌었다.
2. 이 PC 는 스킬 루트가 `~/.claude-personal/skills` 이고 gstack 하위 스킬은 개별 링크가 없다. 옛 PC 경로(`~/.claude/skills`) 기준으로 쓴 문서는 이름이 같아도 호출이 안 된다.
3. 폴백이 한쪽(load)에만 있어 다른 쪽(save) 실패를 가렸다.

## 해결

handoff 의 저장·재개·목록을 스킬 호출 없이 직접 파일 작업으로 바꿈: save 는 `$CHECKPOINT_DIR/<날짜>-<제목>.md` 를 Write 로 쓰고 fingerprint 는 **방금 쓴 파일 이름**(`CP_FILE`) 옆에 저장 (`ls -t` 로 찾지 않음). load/list 는 Read·`ls`. 기존 체크포인트와 같은 frontmatter 형식 유지. 임시 HOME 에서 Step 1~3 bash 실행 → fingerprint 생성 + `jq` 파싱 확인.

## 사전 탐지 방법

```bash
# 스킬 문서가 부르는 스킬 이름이 실제 목록에 있는지
grep -rhoE 'skill="[a-z:-]+"' ~/.claude-personal/skills/*/SKILL.md | sort -u |
  while IFS='"' read -r _ name _; do
    [ -d ~/.claude-personal/skills/"${name#*:}" ] || echo "없음: $name"
  done
```

플러그인 스킬(`superpowers:` 등)은 디렉터리가 달라 "없음" 으로 나올 수 있으니 세션 스킬 목록과 대조한다.

## 체크리스트

- [ ] 스킬 문서에 `Skill <name>` 위임을 적을 때 그 이름이 현재 스킬 목록에 있는지 확인
- [ ] gstack 업그레이드 뒤 다른 스킬이 부르는 gstack 하위 스킬 이름 재확인
- [ ] 위임 실패 폴백은 save/load 양쪽 대칭으로

## 관련

- 메모리: `playbook_new_pc_environment.md` (gstack `/checkpoint` 없음 항목)
- 다른 solution: 이 카테고리 #4 (fallback 체인이 결함을 가림)
- SE #511 (cycle 1774) — `develop-cycle-hub` SKILL "시퀀스의 스킬이 없을 때" 절
