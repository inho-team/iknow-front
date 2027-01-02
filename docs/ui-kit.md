# iKnow UI 키트

`@inho-team/iknow-ui`는 React 19용 공통 컴포넌트와 CSS 디자인 토큰을 제공합니다. `apps/example`은 워크스페이스 의존성으로 사용합니다. 다른 앱에서는 [공개 npm](usage.md#기존-서비스에-설치하기)에서 `npm install --save-exact @inho-team/iknow-ui@0.5.0`으로 설치합니다. `/charts`를 쓸 때만 `recharts@^3.11.3`과 React 버전에 맞는 `react-is`를 함께 설치합니다. 배포 전 후보를 시험하려면 저장소 루트에서 `pnpm --filter @inho-team/iknow-ui build`와 `pnpm --filter @inho-team/iknow-ui pack`을 순서대로 실행하고, 출력된 `.tgz`를 소비 프로젝트에 설치합니다.

앱의 전역 스타일 진입점에서 CSS를 가져옵니다. Next.js App Router에서는 루트 레이아웃에 둡니다.

```tsx
import '@inho-team/iknow-ui/styles.css';
```

공통 글꼴·본문 크기·행간과 한국어 줄바꿈을 쓰려면 `@inho-team/iknow-ui/base.css`도 가져오고 `<body data-iknow-base="">` 또는 적용할 컨테이너에 `data-iknow-base=""`를 지정합니다. 컨테이너의 문서 언어가 한국어이면 어절 단위로 줄을 나누고, 긴 식별자는 넘침을 피하기 위해 줄을 나눌 수 있습니다. 이 기본값은 `iknow-base` CSS 레이어에 있습니다. 같은 영역에 앱이 레이어 밖에서 지정한 조판 값이 우선합니다.

이후 기능 화면에서 필요한 컴포넌트를 가져옵니다.

```tsx
import { Button, Panel, StatusIndicator } from '@inho-team/iknow-ui';

export function StatusPanel({ onRefresh }: { onRefresh: () => void }) {
  return (
    <Panel aria-labelledby="example-title">
      <h2 id="example-title">백엔드 API</h2>
      <div role="status">
        <StatusIndicator tone="positive">정상</StatusIndicator>
      </div>
      <Button onClick={onRefresh}>다시 확인</Button>
    </Panel>
  );
}
```

- `Button`은 HTML 버튼 속성을 받으며 기본 타입은 `button`입니다. 양식을 제출할 때는 `type="submit"`을 지정합니다.
- `Panel`은 제목이나 접근 가능한 이름으로 식별할 영역에 사용합니다. 배치와 내부 여백은 화면에서 지정합니다.
- `StatusIndicator`는 `neutral`, `positive`, `critical`을 지원합니다. 상태의 의미를 텍스트로 넣고, 갱신을 알려야 하는 화면에서는 표시 영역에 `role="status"`를 지정합니다.

입력에는 `TextField`를 사용합니다. 필드의 `id`는 문서 전체에서 고유해야 합니다. 컴포넌트가 레이블을 입력과 연결하고, `hint`와 `error`를 전달하면 기존 `aria-describedby`에 각 안내를 연결합니다. 오류가 있을 때는 입력에 `aria-invalid`를 표시합니다. 입력값 관리, 검증 시점과 오류 문구는 소비 앱이 결정합니다.

```tsx
import { TextField } from '@inho-team/iknow-ui';

<TextField
  id="contact-email"
  name="email"
  type="email"
  label="업무용 이메일"
  hint="서비스 알림을 받을 주소를 입력하세요."
  autoComplete="email"
  required
/>
```

색상, 간격, 글자 크기와 행간은 `packages/ui/styles.css`의 `--iknow-*` 변수에서 관리합니다. 서비스에서 바꿀 값은 UI 키트 CSS를 불러온 다음 앱 CSS에서 필요한 범위에 재정의합니다. `--iknow-border`는 패널과 구분선에, `--iknow-control-border`는 입력 경계에 사용합니다. 화면별 배치는 컴포넌트의 `className`으로 지정합니다. 상태 조회와 요청 관리는 각 앱의 기능 코드에 둡니다.

## 테마와 화면 상태

화면에서는 토큰을 우선 사용하고 색상과 간격을 직접 쓰지 않습니다. 미디어 분기점과 유동 크기 계산의 예외는 주석으로 남깁니다. 기본 테마는 시스템을 따릅니다. html의 data-iknow-theme 값으로 light 또는 dark를 지정할 수 있습니다. Pretendard는 설치된 글꼴만 사용합니다.

| --iknow- 접두사 뒤 이름 | 용도 |
| --- | --- |
| text-display, text-title, text-section, text-body, text-small, text-caption | 56, 36, 20, 16, 14, 12px 기준. 각 이름에 -leading과 -tracking을 붙여 행간과 자간 지정 |
| space-4, 8, 12, 16, 20, 24, 28, 32, 40, 48, 80, 96 | 4px 격자 |
| action, action-hover, action-pressed, action-ink | 기본·호버·누름 배경과 글자 |
| focus, control-border | 인접 배경 대비 3 이상 |
| radius-pill, elevation-1, elevation-2 | 배지, 패널, 팝오버 |
| duration-press, duration-fast, duration-base, ease-standard | 80, 150, 240ms와 공통 속도 곡선. 모션 감소 시 0ms |

숫자와 시각은 .iknow-numeric으로 정렬합니다. pnpm test에서 두 테마의 텍스트 대비 4.5 이상과 간격을 검사합니다.

| 상태 | 표시 및 동작 |
| --- | --- |
| 로딩 | aria-busy와 진행 문구를 제공하고 반복 제출을 차단합니다. |
| 빈 목록 | EmptyState에서 다음 동작 하나를 안내합니다. |
| 오류 | ErrorState로 알리고 제출 후 첫 오류에 포커스를 옮깁니다. TextField의 error로 설명을 연결합니다. 입력 형식은 제출 시 확인하고 수정 후 포커스를 옮길 때 재확인합니다. |
| 안내 | Banner의 info는 status, warning과 critical은 alert를 씁니다. |
| 비활성 | disabled 또는 aria-disabled와 실행 차단을 함께 사용합니다. |
| 제외·로그아웃 | 대상을 밝히고 확인을 받은 뒤 요청합니다. 취소하면 변경하지 않습니다. |

## UI 0.4.0의 버튼과 상태 표시

UI 0.4.0 후보에서 추가해 0.5.0에 함께 게시한 옵션입니다. 모두 선택 사항이며 쓰지 않으면 0.3.0과 마크업과 모양이 같습니다. `styles.css`만 가져오면 됩니다.

| 컴포넌트 | 옵션 | 사용 방법 |
| --- | --- | --- |
| Button | `variant` | primary, weak, neutral, secondary(경계선), critical, ghost, link 중에서 고릅니다. ghost에 `aria-pressed`를 주면 켜진 상태를 표시합니다. |
| Button | `size`, `block` | sm 32px, md 40px, lg 48px, icon 44px 정사각형입니다. 폭 48rem 미만에서는 sm과 md도 44px입니다. icon에는 `aria-label`을 지정합니다. `block`은 폭을 채웁니다. |
| Button | `loading`, `loadingLabel` | 폭과 포커스를 유지하고 클릭과 양식 제출을 막습니다. `disabled` 대신 `aria-disabled`와 `aria-busy`를 씁니다. 문구가 없으면 점 세 개를 표시하고 원래 이름을 유지합니다. |
| Button | `asChild` | 자식 링크 하나를 버튼 모양으로 그립니다. 같은 속성은 자식 값이 우선하고 이벤트 핸들러는 자식, 버튼 순으로 모두 실행합니다. `ref`는 자식에 지정합니다. |
| Badge | `tone` | neutral, info, positive, warning, critical입니다. 점이 필요하면 StatusIndicator를 씁니다. 상태 이름을 글자로 적습니다. |
| Banner | `tone="critical"`, `title`, `icon`, `action` | 하나라도 지정하면 상자 모양이 됩니다. critical은 alert로 알립니다. 아이콘은 장식으로 처리하므로 제목에 뜻을 적습니다. |
| EmptyState, ErrorState | `variant`, `titleAs` | card는 상자, center는 가운데 정렬입니다. 제목 단계는 h2가 기본이며 화면 구조에 맞춰 h3~h6 또는 p로 바꿉니다. |
| ErrorState | `title`, `action`, `retryLabel` | 본문은 children에 적습니다. 다시 시도할 수 없으면 `retry`를 생략하고 `action`에 다른 경로를 둡니다. |

```tsx
<Button variant="secondary" size="sm" loading={saving} loadingLabel="저장 중">저장</Button>
<Button asChild variant="link"><a href="/orders">주문 목록</a></Button>
<ErrorState variant="card" title="목록을 불러오지 못했습니다." retry={reload}>잠시 후 다시 시도해 주세요.</ErrorState>
```

서비스 고유의 모양은 UI 키트 CSS 다음에 아래 변수를 지정해 맞춥니다.

| 대상 | 변수 |
| --- | --- |
| Button | `--iknow-button-` 뒤에 height, padding, radius, gap, icon-size, font-size, font-weight, background, background-hover, background-pressed, border, ink |
| Badge | `--iknow-badge-radius`, `--iknow-badge-font-size`, `--iknow-badge-font-weight` |
| Banner | `--iknow-banner-padding`, `--iknow-banner-radius` |
| EmptyState, ErrorState | `--iknow-state-padding`, `--iknow-state-radius`, `--iknow-state-title-size`, `--iknow-state-title-weight` |

`variant`와 `size`는 버튼에 자기 값을 지정하므로 상위 요소의 변수보다 우선합니다. 특정 모양을 모두 바꿀 때는 같은 선택자를, 버튼 하나만 바꿀 때는 [`className`](#ui-060의-버튼과-확인창)을 씁니다. 색을 바꾸면 글자 대비 4.5 이상을 직접 확인합니다.

```css
.iknow-ui-button[data-variant='weak'] {
  --iknow-button-background: var(--brand-soft);
  --iknow-button-ink: var(--brand-strong);
}
```

## UI 0.5.0의 입력, 대화상자, 탭과 알림

UI 0.5.0에서 추가한 옵션입니다. 모두 선택 사항이며 쓰지 않으면 0.3.0과 마크업과 모양이 같습니다. `styles.css` 다음에 `components.css`를 가져옵니다.

| 컴포넌트 | 옵션 | 사용 방법 |
| --- | --- | --- |
| TextField | `id` 생략 | 생략하면 고유한 값을 만듭니다. `label`, `hint`, `error`에 React 노드를 쓸 수 있습니다. |
| Select | `layout="field"` | 레이블을 위에 두고 `hint`와 `error`를 TextField처럼 연결합니다. 오류가 생겨도 선택값과 포커스가 유지됩니다. `layout` 없이는 `hint`와 `error`를 받지 않습니다. |
| Dialog, Drawer | `layout="panel"`, `footer` | 머리와 `footer`를 고정하고 본문을 스크롤합니다. 열면 제목으로 포커스를 옮깁니다. 닫기 버튼은 아이콘이며 이름은 `closeLabel`입니다. |
| Dialog, Drawer, ConfirmDialog | `closeDisabled`, `closeOnBackdrop` | 처리 중에는 `closeDisabled`로 Esc, 닫기, 배경 누르기를 막습니다. 배경을 눌러 닫기는 기본으로 꺼져 있으며 입력이 있는 창에서는 켜지 않습니다. |
| Dialog, Drawer, ConfirmDialog | `restoreFocus`, `className` | 닫은 뒤 포커스를 받을 요소를 반환합니다. 생략하거나 값이 없으면 연 컨트롤로 돌아갑니다. |
| ConfirmDialog | `title`, `description`, `cancelLabel`, `closeOnConfirm` | `title`을 지정하면 `target`을 생략할 수 있습니다. 취소 버튼은 `layout="panel"`에서 표시합니다. critical이면 취소에, 아니면 실행 버튼에 첫 포커스를 둡니다. 요청이 끝난 뒤 닫으려면 `closeOnConfirm={false}`를 지정합니다. 이때 실행 버튼은 다시 눌릴 수 있으므로 `onConfirm`에서 중복 요청을 막습니다. 버튼에 처리 중 표시가 필요하면 Dialog의 `footer`에 `loading`을 지정한 Button을 넣습니다. |
| Tabs | `variant="line"`, `className` | 탭 줄에 밑줄을 두고 넘치면 줄을 바꿉니다. 탭의 `label`에 건수 같은 React 노드를 쓸 수 있습니다. |
| Toast | `variant="inverse"`, `placement="bottom"` | 본문색을 배경으로 쓰고 화면 아래에 고정합니다. |
| Toast | `closeButton`, `pauseWhenHidden` | `closeButton={false}`면 동작이 있는 알림에만 닫기를 표시합니다. `pauseWhenHidden`은 탭이 가려진 동안 시간을 멈춥니다. |
| Toast 항목 | `icon`, `action` | `action`이 있으면 닫을 때까지 남습니다. 동작 뒤에 닫으려면 `onClick`에서 항목을 제거합니다. |

```tsx
<ConfirmDialog layout="panel" critical open={open} title="장비를 삭제할까요?" description="삭제한 장비는 되돌릴 수 없습니다." action="삭제하기" onClose={close} onConfirm={remove} />
<Select layout="field" label="부서" error={error} value={team} onChange={change}><option>개발</option></Select>
```

| 대상 | 변수 |
| --- | --- |
| TextField, Select | `--iknow-input-height`, `--iknow-input-padding`, `--iknow-input-radius` |
| Dialog, Drawer | `--iknow-dialog-width`, `--iknow-dialog-radius`, `--iknow-drawer-width` |
| Tabs | `--iknow-tab-padding`, `--iknow-tab-panel-gap` |
| Toast | `--iknow-toast-width`, `--iknow-toast-radius`, `--iknow-toast-offset` |

카드에는 기존 Panel을 사용합니다. 여백은 `className`으로, 모서리와 그림자는 `--iknow-panel-radius`와 `--iknow-elevation-1`로 조정합니다.

## UI 0.6.0의 버튼과 확인창

UI 0.6.0 후보에서 추가한 옵션입니다. 아직 게시하지 않았습니다. 기존 앱에서 달라질 수 있는 모양은 [0.6.0 안내](upgrading/0.6.0.md#ui-050에서-060-후보로)에 정리했습니다.

| 컴포넌트 | 옵션 | 사용 방법 |
| --- | --- | --- |
| Button | `size="xl"` | 높이 56px입니다. |
| Button | `bare` | 어느 상태에서도 배경과 경계를 그리지 않고 아이콘 색만 바꿉니다. `size="icon"`과 함께 쓰고 `aria-label`을 지정합니다. 색은 `variant`를 따릅니다. 켜짐을 표시할 때는 `aria-pressed`와 함께 아이콘 모양도 바꿉니다. |
| ConfirmDialog | `layout="simple"` | 머리와 아래의 구분선을 없애고 버튼 폭을 같게 맞춥니다. 기본 최대 폭은 24rem입니다. |
| ConfirmDialog | `buttonSize`, `buttonClassName` | 취소와 실행 버튼에 함께 적용합니다. `layout`을 지정했을 때만 씁니다. |
| Banner | `className`, `titleId` | `titleId`는 제목 요소의 `id`입니다. 바깥 영역의 `aria-labelledby`에서 가리킬 때 씁니다. |
| EmptyState, ErrorState | `className` | 바깥 요소에 붙습니다. |

```tsx
<Button bare size="icon" variant="neutral" aria-label="검색"><SearchIcon /></Button>
<ConfirmDialog layout="simple" buttonSize="lg" critical open={open} title="장비를 삭제할까요?" action="삭제하기" onClose={close} onConfirm={remove} />
```

새 변수를 지정하지 않으면 이전과 같은 모양입니다.

| 대상 | 변수 | 기본값 |
| --- | --- | --- |
| Button 크기 | `--iknow-button-radius-sm`, `-md`, `-lg`, `-xl` | `--iknow-button-radius` |
| Button 크기 | `--iknow-button-font-size-sm`, `-md`, `-lg`, `-xl` | `--iknow-button-font-size`, sm은 14px |
| Button 글자색 | `--iknow-button-ink-hover`, `--iknow-button-ink-pressed` | 평소 글자색. 누름은 hover 값을 따릅니다. |
| Button 글자색 | `--iknow-button-ink-disabled` | `--iknow-neutral` |
| Button 동작 | `--iknow-button-press-scale` | `none`. 0.96처럼 지정하면 누를 때 줄어듭니다. `link`와 `bare` 버튼에는 적용하지 않습니다. |
| Button 여백 | `--iknow-button-padding-block` | 크기별 위아래 여백. 상위 요소에 지정하면 모든 크기에 적용됩니다. |
| Button 초점 | `--iknow-button-focus-offset` | 3px |
| `bare` 버튼 | `--iknow-button-bare-ink`, `--iknow-button-bare-ink-hover` | `variant`별 색 |
| Dialog, Drawer, ConfirmDialog | `--iknow-dialog-backdrop` | 본문색 44% |
| Dialog, Drawer, ConfirmDialog | `--iknow-dialog-title-weight` | 700 |

크기별 변수는 `:root`에 한 번 지정합니다. 같은 버튼에서는 크기별 변수가 `--iknow-button-radius`와 `--iknow-button-font-size`보다 우선합니다. 상태별 글자색은 `variant`마다 지정합니다. `--iknow-button-press-scale`을 쓰면 `prefers-reduced-motion: reduce`에서 `none`으로 되돌립니다.

```css
:root {
  --iknow-button-radius-sm: 6px;
  --iknow-button-font-size-lg: 17px;
}
.iknow-ui-button[data-variant='weak'] {
  --iknow-button-ink-hover: var(--brand-strong);
}
```

Button의 `variant`, `size`, `block`과 Dialog의 `layout` 규칙은 클래스 하나와 우선순위가 같습니다. UI 키트 CSS 다음에 가져온 앱 CSS에서는 `className`에 준 클래스 하나로 모양을 바꿀 수 있습니다. hover, 누름의 배경과 비활성, 초점은 상태까지 적습니다.

```css
.search-button {
  padding: 0;
  background: transparent;
}
.search-button:hover {
  background: var(--brand-soft);
}
```

## UI 0.3.0의 공통 컴포넌트

`@inho-team/iknow-ui/styles.css` 다음에 `@inho-team/iknow-ui/components.css`를 한 번 가져옵니다. 간격과 색은 `--iknow-*` 토큰으로 설정합니다. 브라우저의 모달, 선택, 키보드 동작을 활용해 별도의 헤드리스 런타임 의존성 없이 구현했습니다.

| 서브패스 | 용도와 주요 속성 | 접근성 및 사용 시 주의점 |
| --- | --- | --- |
| `/layout` | Stack, Grid, Container의 gap과 width | 토큰 간격과 page 또는 panel 폭을 사용합니다. |
| `/table` | DataTable의 columns, rows, rowKey, filters, actions, sort, onSort, nextCursor, onMore | caption을 지정하고 정렬 시 커서를 초기화합니다. numeric 열은 우측 정렬합니다. |
| `/dialog` | Dialog, ConfirmDialog, Drawer의 open과 onClose | 트리거를 유지해 닫을 때 초점을 돌려줍니다. ConfirmDialog에서 대상과 동작을 명시하고 삭제에 critical을 사용합니다. |
| `/tabs` | Tabs의 items, value, onChange | 화살표와 Home, End로 이동합니다. 주소와 동기화할 때 value를 쿼리에서 읽고 onChange에서 갱신합니다. |
| `/select` | Select의 label과 네이티브 option | 일반 목록과 타이핑 탐색은 네이티브 선택을 사용합니다. 원격 검색이나 복합 선택은 별도의 콤보박스 설계가 필요합니다. |
| `/toast` | Toast의 items, onDismiss, duration | 최근 3건만 표시합니다. 오류는 alert, 일반 안내는 status로 전달합니다. 중요한 안내는 duration을 0으로 지정합니다. |
| `/skeleton` | Skeleton의 label | 표시 문구를 함께 제공하고 장식 영역은 보조 기술에서 숨깁니다. |

```tsx
import { Stack } from '@inho-team/iknow-ui/layout';
import { Select } from '@inho-team/iknow-ui/select';
<Stack gap={12}><Select label="상태" name="status"><option>대기</option></Select></Stack>
```

## UI 0.3.0의 셸과 대시보드

| 진입점 | 주요 API | 사용 방법 |
| --- | --- | --- |
| ./app-shell | AppShell, NotificationMenu, AccountMenu | nav, activeKey, brand를 지정합니다. 중요 메뉴는 tone을 critical로 지정합니다. |
| ./admin-shell | AdminShell, AdminToolbar, BulkActionBar, MasterDetail, ActivityPanel, PermissionMatrix | groups와 permissions로 탐색을 제한하고 서버에서 권한을 별도로 검사합니다. selected 쿼리로 미리보기를 엽니다. |
| ./dashboard | StatCard, DeltaBadge, KpiGrid, SectionHeader, DateRangePreset | GET 폼과 onChange 제어 방식을 지원합니다. |
| ./range | parseDateRange, dateRangeToSearchParams, resolveDateRangeBounds | 서버에서도 같은 기간 규칙을 적용합니다. |
| ./charts | ChartContainer, LineChart, AreaChart, BarChart, PieChart, DonutChart, Sparkline | 차트 소비자는 Recharts 3.11.3 호환 버전을 설치합니다. labels와 series를 같은 순서로 넘깁니다. |

차트는 화살표로 활성점을 이동하며 범례 버튼으로 시리즈를 숨길 수 있습니다. 접힌 표도 보조 기술로 읽을 수 있습니다. 데이터가 200개를 넘으면 처음과 마지막을 포함해 표본을 표시합니다. 원형 차트는 5개를 초과하면 상위 4개 외의 값을 기타로 합칩니다.
