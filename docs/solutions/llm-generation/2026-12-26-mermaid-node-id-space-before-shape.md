# [llm-generation] Mermaid 노드 id 와 모양 괄호 사이 공백 — auto-fix 추가

**날짜**: 2026-12-26
**발생 파일**: `scripts/scout-geeknews.mjs` → `scripts/generate-lesson.mjs` (generateCustomEntry) + `scripts/lib/mermaid-fix.mjs`
**관련 커밋**: cycle 1924 fix-incident
**재발 여부**: 같은 계열(생성 모델이 실제 파서가 거부하는 Mermaid 형태를 재시도마다 반복) 4번째 — subgraph 공백 id(04-23), subgraph invalid id + bracket(04-26), 엣지 라벨 괄호(10-24) 다음.

## 문제

12-24 GeekNews scout 실행에서 "Firecracker와 gVisor 비교" 글이 Validation 3회 실패로 버려졌다.
3번 모두 같은 형태였다:

```
subgraph Host["Host System"]
    AgentHarness ["AI Agent Harness"]   ← id 와 [ 사이 공백
    KVM ["KVM / Linux Kernel"]
end
```

`subgraph id ["제목"]` 은 정상 문법이지만 **노드** 정의는 `id["라벨"]` 처럼 붙어야 한다. 실제 파서(`mermaid-parse.mjs`)가 `Parse error` 를 낸다.

실행은 `success` 였고 로그 줄 `3️⃣ playbook entry 생성: 1개` 가 후보 수를 성공 수처럼 보여 실패가 묻혔다.

## 원인

- 오류 피드백을 받은 재시도 3회가 모두 같은 형태를 다시 냈다 — 이 계열은 프롬프트·피드백보다 자동 보정이 확실하다 (04-23 이후 같은 결론)
- 자동 보정 규칙이 이 형태를 몰랐다

## 대응

`mermaid-fix.mjs` AUTO-FIX #5: flowchart 에서 줄 맨 앞·화살표(`-->` `---` `==>` `-.->`, 뒤 `|라벨|` 포함) 바로 뒤의 `id <공백>[ ( {` 를 붙인다.

- subgraph/style/classDef/class/click/linkStyle 줄은 건드리지 않음
- 따옴표 안 글자는 가린 채 바꿈
- **`&` 뒤는 보지 않는다** — 첫 구현이 `&` 를 노드 구분자로 봐서 엣지 설명·라벨 안 `Analysis & Context (Logs)` 를 `Context(Logs)` 로 붙였다 (기존 글 5편, 파서는 통과해서 검증으로는 안 보임). 전체 731 블록에 돌려 바뀌는 글 0건으로 확인
- 회귀: `scripts/__tests__/mermaid-parse.test.mjs` "노드 id 와 모양 괄호 사이 공백"

scout 로그 줄은 `entry 후보: N개` + `→ 생성 X / 실패 Y` 로 고침.

## 교훈

자동 보정 규칙을 추가하면 **기존 글 전체에 돌려 바뀌는 글이 0건인지** 본다. 파서 통과만 보면 글자 손상은 안 잡힌다.
