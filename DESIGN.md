# Playbook Hub — Design System

> Source of truth: `src/app/globals.css` (CSS 변수) + `src/app/layout.tsx` (font loading) + 대시보드 모듈 (`src/app/dashboard/dashboard.module.css`).
> 본 문서는 reverse-inferred 스냅샷 + 미해결 vision 입력 영역. 컴포넌트 변경 시 양쪽 동기화 필수.

## 1. Aesthetic — "Dark Operator"

다크 우선, amber accent 한 점, monospace 데이터/지표. 해커 터미널 + 관제 콘솔 감성. 카테고리는 neon terminal palette 로 분리 가시화.

기존 "Neon Terminal cyan #06b6d4" → **amber #d4a04a 로 교체** (이유: cyan 이 카테고리 색 (`cat-context #00bfff`) 와 충돌, 관제탑 lens 에서 amber 가 더 절제됨).

## 2. Typography

| 역할 | Font | Weight | 로드 방식 |
|---|---|---|---|
| Display (heading) | Satoshi | 700 / 900 | Fontshare CDN `<link>` (layout.tsx) |
| Body (한글·라틴 공통) | Pretendard Variable | 100~900 | jsDelivr CDN `<link>` (layout.tsx) |
| Code | JetBrains Mono | 400 / 600 | `next/font/google` (PR #155) |
| 대시보드 본문 | Inter | — | `next/font/google` (`src/lib/fonts.ts`, `/dashboard` 전용) |
| 대시보드 숫자·지표 | JetBrains Mono | — | `next/font/google` (`src/lib/fonts.ts`, `/dashboard` 전용) |

CSS 변수 (`globals.css` `@theme inline`):
- `--font-display: 'Satoshi', 'Pretendard Variable', system-ui, sans-serif`
- `--font-body: 'Pretendard Variable', system-ui, sans-serif`
- `--font-code: var(--font-jetbrains-mono), ui-monospace, monospace`
- 대시보드: `--font-dashboard-sans` / `--font-dashboard-mono` (`dashboard.module.css` 에서만 참조)

> 2026-12-16 (cycle 1735): Geist Sans / Geist Mono 를 폰트 목록에서 뺐다. 패키지도 `<link>` 도 없어 한 번도 로드된 적이 없고, 그 폰트가 설치된 PC 에서만 글꼴이 달라지는 이름이었다. 쓰는 곳이 0 이던 `--font-data` 도 함께 삭제.

## 3. Color

### 3a. Base (Dark — default)

| 토큰 | HEX | 용도 |
|---|---|---|
| `--bg` | #0e0f12 | body 배경 |
| `--surface` | #16181d | card / panel |
| `--surface-hover` | #1c1f25 | hover state |
| `--border` | #2a2d34 | divider / outline |
| `--text` | #e8e9eb | primary text |
| `--muted` | #8a8e96 | secondary text |
| `--accent` | #d4a04a | link / focus / brand |
| `--accent-hover` | #e0b25c | accent hover |
| `--on-accent` | #0e0f12 | accent 로 채운 버튼 위 글자 (흰색은 2.35:1) |

### 3b. Light (`[data-theme="light"]`)

| 토큰 | HEX |
|---|---|
| `--bg` | #fafafa |
| `--surface` | #ffffff |
| `--surface-hover` | #f0f0f5 |
| `--text` | #1a1a2e |
| `--muted` | #6b6b80 |
| `--border` | #e0e0e8 |
| `--accent` | #895a22 (dark amber 와 같은 색상, 대비 4.5:1 까지 어둡게) |
| `--accent-hover` | #6f4819 |
| `--on-accent` | #ffffff |

### 3c. Category (Neon Terminal)

| Category | Token | Dark | Light |
|---|---|---|---|
| prompt-engineering | `--cat-prompt-engineering` | #ffd700 | #815c0a |
| context-engineering | `--cat-context-engineering` | #00bfff | #006d91 |
| harness-engineering | `--cat-harness-engineering` | #ff4757 | #c40011 |
| agents | `--cat-agents` | #00ff88 | #13684b |
| evaluation | `--cat-evaluation` | #ccff00 | #586e00 |
| infrastructure | `--cat-infrastructure` | #708090 | #364a5c |
| frontend-ai | `--cat-frontend-ai` | #ffa07a | #663124 |
| project-ops | `--cat-project-ops` | #ff6348 | #903a03 |
| data-engineering | `--cat-data-engineering` | #ff69b4 | #c00060 |
| android-ai | `--cat-android-ai` | #3ddc84 | #1c500e |
| reports | `--cat-reports` | #9ca3af | #636363 |

규칙:
- 토큰 이름 = `--cat-<카테고리 slug>`. 화면(DOM)은 `categoryColor(slug)` (`src/lib/schema.ts`) 로 이 변수를 참조한다 — 테마를 따라 바뀐다.
- CSS 변수를 못 읽는 곳(지식 그래프 캔버스, OG 이미지)만 `CATEGORY_COLORS` HEX 를 쓴다. 두 곳의 다크 값 일치는 `tests/category-colors-sync.test.ts` 가 검증한다. 카테고리 추가 시 `schema.ts` + `globals.css` (`:root`, `[data-theme="light"]`, `@theme`) 를 같이 고친다.
- Light 값은 Dark 와 같은 색상(hue)을 어둡게 한 것. 기준: 흰 바탕 위 15% 틴트 칩에서 글자 대비 4.5:1 이상 (계산값, 화면 확인 전). 바꾸기 전에는 네온 색이 그대로 나가 대비가 1.13~3.88 이었다.
- 알려진 한계: Light 에서 harness-engineering ↔ project-ops, agents ↔ android-ai 가 거의 같은 색으로 모인다 (Dark 에서도 앞 쌍은 가깝다). 색만으로 구분해야 하는 곳은 라벨이 같이 나오는지 확인.

### 3d. Semantic

| 의미 | Token | Dark | Light |
|---|---|---|---|
| success | `--success` | #00ff88 (= cat-agents) | #047250 |
| warning | `--warning` | #ffd700 (= cat-prompt-engineering) | #965304 |
| error | `--error` | #ff4757 (= cat-harness-engineering) | #c01f1f |
| info | `--info` | #00bfff (= cat-context-engineering) | #1556e6 |

> Dark 에서 semantic 색은 카테고리 색과 값이 같다 ("agents 카테고리 = success 색"). 시각 혼동 가능 — 공개 대비 lens 에서 재검토 필요. `--info` 는 `/projects` 의 머지된 PR 번호에만 쓴다.

글자 대비 규칙 (cycle 1758, `tests/ui-colors.test.ts` 가 검증):
- accent·semantic 글자는 두 테마에서 `--bg`/`--surface`/`--surface-hover` 위 4.5:1 이상, 자기 색 10% 틴트 상자(`bg-accent/10` 등) 위에서도 4.5:1 이상.
- 대시보드 상태 색(`--d-low` 등)은 라이트 값이 따로 있다. 배지 배경은 `color-mix` 로 글자색에서 만든다.
- `text-white`, `text-green-400` 처럼 테마를 따르지 않는 색 클래스는 쓰지 않는다.
- hover 로만 나타나는 버튼은 `[@media(hover:hover)]:opacity-0` 으로 쓴다. `opacity-0` 만 쓰면 터치 기기에서 투명한 채로 눌린다.

## 4. Spacing & Radius

Spacing scale: Tailwind 기본 scale 사용 (4px 단위).

| Radius | Token | px |
|---|---|---|
| sm | `--radius-sm` | 6 |
| md | `--radius-md` | 8 |
| lg | `--radius-lg` | 12 |

## 5. Layout

- `body`: `min-h-screen antialiased pb-14 lg:pb-0` (모바일 하단 nav 공간 확보)
- 데스크탑: `MobileNav` hidden (lg+), 데스크탑 nav 는 페이지별 Header

Container 폭 — 토큰 없음, Tailwind 기본 scale 직접 사용 (현행):

| 폭 | 쓰는 곳 |
|---|---|
| `max-w-3xl` (768px) | 위키 본문, 타임라인 |
| `max-w-4xl` (896px) | 프로젝트, 하네스 저널 |
| `max-w-5xl` (1024px) | 어드민 |
| 1440px (`dashboard.module.css .container`) | 대시보드 |

> 2026-12-16 (cycle 1735): `--container-narrow/default/wide` (720/960/1200) 토큰 삭제. 2026-05 에 정의만 하고 쓰는 곳이 0 이었고, 실제 페이지 폭과 어느 값도 맞지 않았다.

## 6. Motion

`disableTransitionOnChange` (theme switch 깜박임 방지). 전환은 Tailwind `transition-colors` 기본값 (150ms) 을 그대로 쓴다 — 47곳. 그 외 `transition-transform` 3곳, `transition-opacity` 2곳, 대시보드 행 hover `0.15s ease` 1곳.

> 2026-12-16 (cycle 1735): `--duration-*` / `--easing-*` 토큰 삭제. 2026-05 에 정의만 하고 쓰는 곳이 0 이었다. 전환 시간을 여러 단계로 나눌 일이 생기면 그때 다시 정의한다.

Magnetic mode / Cursor glow / Neon glow effect 는 과거 사양 — 현행 코드 0건 grep 확인 후 **폐기**.

## 7. Prose (MDX)

`.prose-custom` 클래스로 위키 본문 스타일링. 주요 규칙:
- h2: 1.5rem 700, display font, letter-spacing -0.02em
- h3: 1.25rem 700, display font
- h4: 1.125rem 700, display font / h5·h6: 1rem 700
- h1 은 h2 와 같은 모양 (페이지 제목은 요약 카드가 그린다)
- 제목 scroll-margin-top 80px: 앵커 이동 시 고정 헤더에 가리지 않게
- code (인라인): 0.875em, surface bg, border
- pre: shiki 인라인 bg 보존 + radius-md
- blockquote: accent 좌측 보더 3px, italic muted
- table: 2px bottom border (th), 1px (td)

## 8. 알려진 어긋남 (미해결)

- **코드 블록**: 라이트 테마에서도 어두운 배경 그대로 (Shiki 다크 테마 고정). 읽는 데 문제는 없어 그대로 둠.
- **OG 이미지**: 다크 팔레트 값을 `PALETTE` 상수로 복사해 둔 것 (CSS 변수 못 읽음). `globals.css` 다크 값을 바꾸면 같이 고친다.
- **라이트 카테고리 색 구분 (cycle 1738 조정)**: 명도만 일괄로 내렸을 때 harness-engineering ↔ project-ops, agents ↔ android-ai, infrastructure ↔ reports 가 거의 같은 색이 돼서 7개 값을 벌렸다. 기준은 "라이트에서 가장 가까운 쌍이 다크에서 가장 가까운 쌍보다 멀 것" (테스트로 고정). 다만 project-ops·frontend-ai 는 둘 다 갈색 계열, agents·android-ai 는 둘 다 초록 계열이라 작은 점(사이드바·그래프)에서는 여전히 비슷해 보일 수 있다 — 칩 비교 이미지로만 확인했고 지식 그래프 화면에서는 보지 않았다.

### 캔버스·SVG 가 테마를 따르는 방식 (cycle 1736, 화면 캡처로 확인)

CSS 변수를 직접 못 쓰는 두 곳은 테마가 바뀔 때 `getComputedStyle` 로 `globals.css` 값을 읽는다.

- **Mermaid** (`mermaid-renderer.tsx`): `base` 테마 + `--bg/--surface/--text/--muted` 등에서 만든 변수. 테마 전환 시 `data-chart` 에 둔 원본으로 다시 그린다. 그린 뒤 노드마다 실제 채움색을 읽어 글자색을 고른다 (`src/lib/color-contrast.ts`) — 엔트리 다수가 `style X fill:#f9f` 처럼 밝은 채움색만 지정해 테마 글자색으로는 묻히기 때문.
- **지식 그래프** (`knowledge-graph.tsx`): 배경·링크·노드·라벨 색을 같은 방식으로 읽는다. 읽은 값은 `toHex6` 로 6자리로 맞춘다 — 빌드가 `#00ff88` 을 `#0f8` 로 줄여 내보내는데 뒤에 투명도 두 자리를 붙여 쓰기 때문.
- **엔트리 목차** (`toc.tsx`): 목차가 있으면 `wiki/layout.tsx` 가 `has-[[data-toc]]` 로 본문 오른쪽을 비운다. 이전엔 1280~1570px 폭에서 목차가 본문 위에 겹쳤다.

## 9. Reference

- `src/app/globals.css` — CSS 변수 source of truth
- `src/lib/schema.ts` — `CATEGORY_COLORS` (HEX) / `categoryColor()` (CSS 변수 참조)
- `src/app/layout.tsx` — font loading (Satoshi / Pretendard / JetBrains Mono)
- `src/lib/fonts.ts` — 대시보드 전용 폰트 (Inter / JetBrains Mono)
- `src/app/dashboard/dashboard.module.css` — 대시보드 `--d-*` 변수 (SYNC 필수)
- PR #155 — JetBrains Mono next/font 마이그레이션
- 본 문서 갱신 ≥ 4주 시 `develop-cycle-hub design-system` chain trigger
