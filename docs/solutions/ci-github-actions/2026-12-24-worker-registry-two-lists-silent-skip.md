# [ci-github-actions] 등록부 두 목록(registered / workers)이 어긋나면 알림과 PAT 안내가 그 워커를 조용히 뺀다

**날짜**: 2026-12-24 (cycle 1880)
**발생 파일**: `.github/workflows/notify-workers.yml`, `scripts/pat-required-access.mjs`, `workers.config.json`
**재발 여부**: 등록부 복제 목록 누락 계열 4회째 — 12-14 notify-workers 하드코딩 표(silver 누락), 1876 scout PROJECTS, 1877 관제탑 projects.ts·measure-pull-evidence. 이번은 실제 누락이 아니라 잠복 결함(현재 두 목록 일치)

## 문제

`workers.config.json` 안에 워커 목록이 두 벌 있다.

- `registered`: 이름 목록. `notify-workers.mjs` 가 알림 대상(`[all]` entry 등)을 고를 때 쓴다
- `workers`: 이름 → `repo` 맵. `notify-workers.yml` 이 저장소를 찾고, `pat-required-access.mjs` 가 GH_PAT 발행 안내의 저장소 목록을 만든다

`registered` 에 새 워커를 넣고 `workers` 맵을 빠뜨리면:

1. `notify-workers.yml` 은 `::warning::unknown worker ... — skip` 후 계속 → 다른 워커가 성공하면 run 은 `success`. 그 워커만 알림 없이 빠지고 self-report 이슈도 안 생긴다
2. `pat-required-access.mjs` 는 형식이 맞지 않는 항목을 버리는 것이 정상 동작이라 안내에서 그 저장소가 사라진다 → 그대로 토큰을 발행하면 #6218(silver 권한 없음)과 같은 실패

두 목록이 일치하는지 보는 검사가 없었다.

## 해결

- `notify-workers.yml`: repo 를 못 찾은 워커를 FAILED 와 reasons 파일에 넣는다 → step 이 exit 1 → self-report 이슈 본문에 "workers.<이름>.repo 가 없음 → 등록부 보완 필요" 가 실린다
- `pat-required-access.mjs`: `unmappedWorkers()` 추가. 안내 맨 앞에 "⚠️ 저장소를 알 수 없는 등록 워커" 경고. 안내 생성 자체는 실패시키지 않는다 (실패시키면 만료 알림까지 막힌다)
- 사용처 목록 보완: 워커 저장소 Issues 쓰기는 notify-workers 뿐 아니라 incident-followup(lesson-pending 알림 생성·닫기·라벨)도 쓴다

## 예방

- `pat-required-access.test.mjs` "workers.config.json 등록부 대조": `registered`(허브 제외) 와 `workers` 맵 키가 같아야 통과 — CI 에서 어긋남을 막는다
- `notify-workers-step.test.mjs`: repo 없는 워커 → exit 1 + 사유 기록 (옛 코드에서는 실패하는 것 확인)
- 워커 목록이 필요한 새 코드는 손 목록을 만들지 말고 `workers.config.json` 을 읽는다. 두 필드 중 하나만 읽을 때는 다른 쪽과 어긋날 수 있음을 기억할 것
