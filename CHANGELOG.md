# 변경 기록

## 미출시

이 소스와 core 0.7.0, UI 0.6.0 후보부터 Apache-2.0을 적용합니다. 기존 npm 배포본의 사용 조건은 변경하지 않습니다.

core 0.7.0과 UI 0.6.0 후보입니다. 변경 내용과 확인 방법은 [core 0.7.0 안내](docs/upgrading/0.7.0.md)와 [UI 0.6.0 안내](docs/upgrading/0.6.0.md#ui-050에서-060-후보로)에 있습니다.

### 추가
- core에 `fetch`를 주입받는 API 클라이언트용 전송 함수 `createBffFetch`와 오류 응답을 해석하는 `readBffError`를 추가했습니다.
- UI의 Button에 `size="xl"`, 배경 없는 아이콘 버튼 `bare`와 크기별 모서리·글자, 상태별 글자색, 누름 축소, 초점 링 간격 변수를 추가했습니다.
- ConfirmDialog에 구분선 없는 `layout="simple"`과 `buttonSize`, `buttonClassName`을 추가했습니다.
- Banner에 `className`과 `titleId`를, EmptyState와 ErrorState에 `className`을 추가했습니다.
- 대화상자의 배경 막 색과 제목 굵기 변수를 추가했습니다.

### 변경
기존 앱의 모양이 달라질 수 있습니다. [이전 모양을 유지하는 방법](docs/upgrading/0.6.0.md#모양이-달라질-수-있는-경우)을 확인합니다.

- Button의 `variant`, `size`, `block`과 Dialog의 `layout` 규칙을 앱의 클래스 하나로 바꿀 수 있습니다. 이전에 무시되던 앱 규칙이 적용될 수 있습니다.
- Button의 hover 모양은 마우스처럼 hover가 되는 기기에서만 적용합니다.
- CSS 초기화를 쓰는 앱에서도 Dialog와 ConfirmDialog가 가운데에 놓이고 제목이 굵게 표시됩니다.
- `layout` 없는 ConfirmDialog에서 critical 실행 버튼의 글자가 hover 중에 읽기 어렵던 문제를 고쳤습니다.

아래 줄은 선언이 달라진 항목을 알리는 API 검사용 표기입니다. 선택 항목만 늘어나 기존 호출은 고치지 않아도 됩니다.

- BREAKING ui 0.6.0 .:Banner
- BREAKING ui 0.6.0 .:Button
- BREAKING ui 0.6.0 .:ButtonProps
- BREAKING ui 0.6.0 .:ButtonSize
- BREAKING ui 0.6.0 .:EmptyState
- BREAKING ui 0.6.0 .:ErrorState
- BREAKING ui 0.6.0 ./dialog:ConfirmDialog
- BREAKING ui 0.6.0 ./dialog:ConfirmDialogProps

## UI 0.5.0 (2027-01-02)

[ui-v0.5.0](https://github.com/inho-team/iknow-front/tree/ui-v0.5.0)에서 만든 패키지를 npm에 게시하고 내려받은 파일의 SHA-512를 대조했습니다. 따로 게시하지 않은 [UI 0.4.0 후보의 변경](docs/upgrading/0.4.0.md#ui-030에서-040-후보로)도 포함했습니다. 0.3.0에서 바로 올리려면 [UI 0.5.0 안내](docs/upgrading/0.5.0.md#ui-030에서-050으로)를 확인합니다.

### 추가
- UI의 Button에 `variant`, `size`, `block`, `loading`, `loadingLabel`, `asChild`와 `ref` 타입을 추가했습니다.
- UI에 점이 없는 상태 표시 `Badge`를 추가했습니다.
- Banner에 `critical`과 제목·아이콘·동작을, EmptyState와 ErrorState에 `variant`, `titleAs`를, ErrorState에 `title`, `action`, `retryLabel`을 추가했습니다.
- 색 토큰 `--iknow-action-bg`, `--iknow-warning`, `--iknow-warning-bg`를 두 테마에 추가했습니다.
- UI의 Dialog, Drawer, ConfirmDialog에 머리와 아래 동작을 고정하는 `layout="panel"`과 닫기·초점 옵션을 추가했습니다.
- Select에 도움말과 오류를 연결하는 `layout="field"`를, Tabs에 `variant="line"`을, Toast에 `variant="inverse"`, `placement`, 동작 버튼을 추가했습니다.
- TextField의 `id`를 생략할 수 있고 레이블과 안내에 React 노드를 쓸 수 있습니다.

아래 줄은 선언이 달라진 항목을 알리는 API 검사용 표기입니다. 선택 항목만 늘어나 기존 호출은 고치지 않아도 됩니다.

- BREAKING ui 0.4.0 .:Banner
- BREAKING ui 0.4.0 .:Button
- BREAKING ui 0.4.0 .:EmptyState
- BREAKING ui 0.4.0 .:ErrorState
- BREAKING ui 0.5.0 .:TextField
- BREAKING ui 0.5.0 .:TextFieldProps
- BREAKING ui 0.5.0 ./dialog:ConfirmDialog
- BREAKING ui 0.5.0 ./dialog:DialogProps
- BREAKING ui 0.5.0 ./select:Select
- BREAKING ui 0.5.0 ./tabs:Tab
- BREAKING ui 0.5.0 ./tabs:Tabs
- BREAKING ui 0.5.0 ./toast:Notice
- BREAKING ui 0.5.0 ./toast:Toast

## core 0.6.0 (2027-01-02)

[core-v0.6.0](https://github.com/inho-team/iknow-front/tree/core-v0.6.0)에서 만든 패키지를 npm에 게시하고 내려받은 파일의 SHA-512를 대조했습니다. 변경 내용과 확인 방법은 [0.6.0 안내](docs/upgrading/0.6.0.md)에 있습니다.

### 추가
- core의 readBffJson과 readBffResult에 허용 경로를 지정하는 `pathPrefix` 옵션과 PATCH 메서드를 추가했습니다. 기본 접두사는 `/api/v1/`로 유지합니다.

### 변경
- `%2F`나 `%5C`를 구분자로 해석하면 허용 접두사를 벗어나는 경로를 요청 전에 거절합니다.
- 설치 문서를 공개 npm의 게시 버전 기준으로 고쳤습니다.

아래 두 줄은 선언이 달라진 항목을 알리는 API 검사용 표기입니다. 선택 항목만 늘어나 기존 호출은 고치지 않아도 됩니다.

- BREAKING core 0.6.0 ./browser:BffReadOptions
- BREAKING core 0.6.0 ./browser:readBffJson

## core 0.5.0, UI 0.3.0 (2026-12-31)

공개 npm에 처음 게시한 버전입니다.

### 추가
- [UI 0.3.0](docs/upgrading/0.3.0.md)에 사용자·관리자 셸, 기간 필터, KPI와 선택적 Recharts 차트를 추가했습니다. 구매 승인 예제는 EXAMPLE_APPROVALS=1로 빌드하고 실행할 때만 열립니다.
- UI 0.3.0에 레이아웃, 표, 대화상자, 탭, 선택, 알림, 로딩 서브패스를 추가했습니다.
- Spring 명세와 BFF 명세에서 각각 타입을 생성하고 zod 모델과 비교합니다.
- core에 Result, readBffResult, AsyncState와 브랜드 ID 파서를 추가했습니다.
- core에 zod 계약 스키마를 추가하고 예제의 모듈 의존성과 BFF 입출력을 검사합니다.
- core 0.5.0은 [0.5.0 안내](docs/upgrading/0.5.0.md)에 따라 zod 런타임 의존성, contracts·ids 진입점과 결과 타입을 포함합니다.
- core 0.4.0 후보 단계에서 요청 메서드, JSON 본문, Retry-After와 Permissions-Policy 옵션을 추가했습니다. [0.4.0 안내](docs/upgrading/0.4.0.md)를 확인합니다.
- UI 0.2.0 후보에 테마, 모션 감소, 공통 상태 컴포넌트를 추가했습니다.

### 변경
- 예제에 가입 동의, 요청별 CSP, 계정 오류 안내와 제외 확인 절차를 적용했습니다.
