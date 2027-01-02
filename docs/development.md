# 개발 및 오류 수정 기준

코드에서 동작을 읽을 수 있도록 이름과 타입을 정합니다. 주석에는 호환성 제약, 예외 처리의 이유처럼 코드를 읽어도 알기 어려운 근거만 남깁니다. 설계 결정, 설정 방법과 복구 절차는 `docs/`에 적고 README에서 연결합니다.

화면·버튼·토스트·빈 상태·오류 문구는 [사용자 문구 규칙](../.claude/skills/ui-copy/SKILL.md)을 따릅니다. 사용자에게 무슨 뜻인지와 다음에 할 일만 적고, 프롬프트·DB 스키마·enum·내부 상태·오류 코드는 넣지 않습니다.

## 변경을 검증하는 방법

1. 오류를 재현한 명령, 입력 조건과 실패한 검사를 확인합니다. 입력에 비밀 값이 있으면 기록에서 제외합니다.
2. `pnpm lint` 출력에서 첫 번째 오류의 파일, 위치와 규칙을 확인합니다. 타입 단언, 검사 제외, 기대값 삭제로 오류를 숨기지 않습니다. 공개 응답을 바꿔야 할 때는 소비 코드와 기존 계약을 먼저 확인합니다.
3. 원인을 수정한 뒤 같은 입력으로 실패가 사라졌는지 확인하고 저장소 루트에서 `pnpm check`를 실행합니다. 새 실패 경로에는 회귀 테스트를 추가합니다.

개발자가 보는 오류에는 실패한 작업, 실제로 확인한 상태, 기대한 값이나 범위, 다음 확인 지점을 적습니다. 오류 코드가 있으면 검사와 문서에서 같은 코드를 사용합니다. 원인을 모르면 관찰한 사실만 적습니다. 토큰, 비밀번호, 쿼리 문자열과 응답 원문은 오류에 넣지 않습니다.

## 검사 결과를 읽는 예

| 오류 코드 | 확인한 문제 | 먼저 확인할 위치 |
| --- | --- | --- |
| `BFF_PATH` | 호출 경로가 같은 출처의 허용 범위(기본 `/api/v1/`)를 벗어났거나 `pathPrefix` 형식이 잘못됐습니다. | 클라이언트가 조합한 상대 경로와 `pathPrefix` 값을 확인합니다. |
| `BFF_HTTP`, `HEALTH_HTTP` | 서버가 오류 상태를 반환했습니다. | 메시지에 표시된 HTTP 상태와 해당 라우트의 로그를 확인합니다. |
| `BFF_NETWORK`, `BFF_TIMEOUT` | 브라우저가 BFF 응답을 받지 못했거나 제한 시간(기본 5초)을 넘었습니다. | 네트워크 상태, BFF 서버 로그와 해당 라우트의 응답 시간을 확인합니다. |
| `BFF_CONTRACT` | 상류 성공 응답이 스키마와 달라 BFF가 502를 반환합니다. | 요청 ID로 응답 형식과 contracts.ts를 대조합니다. 요청 스키마 위반은 상류 호출 전에 400으로 거절합니다. |
| `BFF_JSON`, `HEALTH_JSON` | 응답 본문을 JSON으로 읽을 수 없습니다. | 본문 전송이 완료됐는지와 서버의 응답 형식을 확인합니다. |
| `HEALTH_CONTRACT` | JSON에 기대한 `status="ok"`가 없습니다. | 백엔드의 `GET /health` 응답 계약을 확인합니다. |
| `HEALTH_ORIGIN`, `HEALTH_CONNECT`, `HEALTH_TIMEOUT` | 각각 주소 구성, 연결, 3초 응답 제한에서 실패했습니다. | 순서대로 `API_ORIGIN` 설정, 백엔드 연결, 백엔드 응답 시간을 확인합니다. |
| `READINESS_HTTP`, `READINESS_JSON`, `READINESS_CONTRACT`, `READINESS_CONNECT`, `READINESS_TIMEOUT` | 기본 준비 상태 경로인 `GET /ready`에서 같은 종류의 오류가 발생했습니다. | HTTP 503이면 백엔드가 사용하는 의존성부터 확인합니다. HTTP 404이면 백엔드에 `/ready`가 배포됐는지와 `API_HEALTH_MODE` 설정을 확인합니다. |
| `API_ORIGIN_DEFAULT` | 운영 모드에서 `API_ORIGIN` 없이 서버를 시작해 기본 주소 `http://127.0.0.1:3100`을 사용합니다. 서버 시작 시 한 번 기록합니다. | 배포 환경 변수에 백엔드 주소를 지정합니다. |
| `HEALTH_UNEXPECTED` | 상태 확인 중 분류하지 않은 오류가 발생했습니다. | 서버 로그의 앞뒤 기록과 배포된 패키지 버전을 확인합니다. |
| `HEALTH_MODE` | 서버의 `API_HEALTH_MODE` 값이 유효하지 않습니다. | 준비 상태를 확인하려면 값을 지우거나 `readiness`를 지정합니다. 이전 백엔드의 프로세스 상태를 확인하려면 `liveness`를 지정합니다. |

브라우저는 기존 `online` 값으로 연결 상태를 표시합니다. 서버 측 원인 진단에는 위 오류 코드를 사용합니다. 코드에서는 메시지를 해석하지 않고 `BffError`와 `HealthReadError`의 `code` 속성으로 분기합니다.

## 브라우저 회귀 검사

저장소 루트에서 `pnpm build`로 프로덕션 빌드를 만들고, 최초 한 번 `pnpm exec playwright install chromium firefox webkit`을 실행한 뒤 `pnpm test:e2e`로 검사합니다. 브라우저 테스트는 임시 포트에 예제 앱과 테스트용 백엔드를 시작하고, 초기 로딩, 키보드 재확인, 중복 요청 차단, HTTP 503 이후 포커스 유지와 복구를 확인합니다. Chromium의 데스크톱과 폭 320 CSS px, Firefox 데스크톱과 WebKit 폭 390 CSS px에서 정상 화면의 가로 넘침을 검사합니다. 정상, 재확인 대기, 실패, 복구 및 404 화면에서는 axe로 접근성 위반을 검사합니다.

PR의 개발 표준 워크플로는 `pnpm check`가 만든 빌드로 같은 검사를 실행합니다. 실패하면 실행 기록을 `browser-test-results` 아티팩트에 올립니다. 로컬에서는 `test-results/`에 저장된 `trace.zip`을 `pnpm exec playwright show-trace`로 열 수 있습니다.

## 실제 Spring Boot 연결 검사

두 저장소를 로컬에서 함께 검증하려면 Node.js 24 이상, pnpm 10.32.1, JDK 17 이상과 Playwright Chromium을 준비합니다. 먼저 `iknow-back` 루트에서 라이브러리 후보를 로컬 Maven 저장소에 만들고 MyBatis가 포함된 Spring 예제를 빌드합니다.

```sh
./spring/gradlew -p spring publishAllPublicationsToCandidateRepository
./spring/gradlew -p spring/example "-PiknowRepository=file://$PWD/spring/build/repository" \
  -Pstorage=mybatis -PwithActuator=true :core:application:bootJar
```

`iknow-front` 루트에서 Next.js 예제를 빌드하고 앞에서 만든 Spring Boot JAR를 지정합니다.

```sh
pnpm build
pnpm exec playwright install chromium
SPRING_BOOT_JAR=/path/to/iknow-back/spring/example/core/application/build/libs/application.jar pnpm test:spring
```

검사는 임시 포트에서 두 앱을 시작하고 H2 연결 풀의 유일한 연결을 빌렸다가 반환합니다. Spring의 `/health`는 계속 HTTP 200이고, `/ready`와 Next.js BFF는 HTTP 200 → 503 → 200으로 바뀌어야 합니다. 장애 중 첫 페이지에 실패 문구가 표시되는지, 폭 320 CSS px에서 키보드로 다시 확인할 때 버튼 포커스가 유지되고 정상 표시가 돌아오는지도 확인합니다. PR에서는 모의 API를 쓰는 브라우저 검사와 실제 Spring Boot 연결 검사를 실행합니다. 연결 검사는 SPRING_SOURCE에 지정한 공개 백엔드 커밋에서 JAR를 빌드합니다. 사전 릴리스로 전환할 때는 SPRING_FIXTURE_TAG와 SPRING_FIXTURE_SHA256을 함께 갱신합니다. GitHub Actions에서 TEST_WORKFLOWS와 TEST_WORKFLOW_LOAD 중 하나라도 1이 아니면 검사가 실패합니다.

## 저장 요청과 복구 시간 측정

저장 기능이 포함된 새 Spring 예제 JAR를 준비하고 다음 검사를 실행합니다. 브라우저 검사는 먼저 `pnpm build`로 만든 결과를 사용합니다.

```sh
TEST_WORKFLOWS=1 TEST_WORKFLOW_LOAD=1 SPRING_BOOT_JAR=/path/to/application.jar pnpm test:spring
```

부하 검사는 테스트가 직접 시작한 루프백 Spring 서버와 H2 연결 하나를 사용합니다. 두 계정을 번갈아 사용하며 묶음마다 같은 키로 8건을 동시에 전송하고 10번 반복합니다. 계정별 쓰기 한도는 유지하며 별도 연동 검사에서 보고서 생성 한도와 Retry-After 전달을 확인합니다. 응답 80건에서 서로 다른 메모 ID가 10개인지 확인하고 p50, p95와 최대 지연을 출력합니다. 이 결과는 환경에 따라 달라지므로 운영 처리량 추정에 사용하지 않습니다.

## 접근성 검토

pnpm test:e2e로 320px, 글자 크기 200%, Tab 순서, 포커스 링, 목표 높이 44px(최소 24px), 오류 후 첫 입력, 모션 감소 및 axe를 확인합니다. Windows 고대비 모드에서 윤곽선과 버튼 경계를 확인하고 스크린리더로 이름·역할·현재 값과 오류 안내를 확인합니다.

## 모듈 의존성

pnpm lint와 pnpm check에서 tools/boundaries.mjs가 dependency-cruiser의 .dependency-cruiser.cjs 규칙과 클라이언트의 간접 의존성을 검사합니다. 순환, 기능 간 참조와 역방향 참조를 금지합니다. 생성된 api.d.ts는 검사에서 제외하고 타입으로만 가져옵니다. 클라이언트는 server-only, 서버 진입점, Node 내장 모듈, next/headers를 참조할 수 없습니다. 서버 설정 테스트는 react-server 조건에서 별도로 실행합니다.

## 장애 복구 검사

pnpm test:e2e는 프로덕션 빌드의 계정 렌더 오류를 브라우저에서 주입해 제목 포커스, digest 로그와 민감 정보 제외, 다시 시도 및 axe를 확인합니다. 전역 오류 화면은 실제 컴포넌트의 하이드레이션 전 HTML을 확인합니다. 계정 목록의 503·오프라인 재시도와 상태 확인의 오프라인·실제 5초 제한 후 키보드 복구도 검사합니다.

## 프런트 성능 예산

Node 24, Next.js 프로덕션 빌드에서 `pnpm check` 후 `pnpm size`, `pnpm exec playwright test --project=performance`를 실행합니다. 전체 pnpm test:e2e에도 측정이 포함됩니다. Ubuntu 24.04 기준은 [PR #43의 check 실행 로그](https://github.com/inho-team/iknow-front/actions/runs/52121419307/job/161166945096)에서 가져왔습니다. 커밋 3102838에서 Chromium으로 측정했으며 시간은 소수 첫째 자리, CLS는 넷째 자리까지 표시합니다. 아래 크기는 바이트입니다. Windows 기준값에 10% 여유를 더해 1,000바이트 단위로 올림했습니다. 이 범위를 넘는 변경은 청크 구성과 의존성을 먼저 확인하고 비교 자료를 PR에 남깁니다.

| gzip 측정 대상 | Windows | Ubuntu CI | 상한 |
| --- | ---: | ---: | ---: |
| / 첫 JS | 175537 | 175546 | 194000 |
| /account 첫 JS | 177624 | 177634 | 196000 |
| 404 첫 JS | 141274 | 141281 | 156000 |
| 정적 JS·CSS 합계 | 225621 | 225623 | 249000 |
| 가장 큰 청크 | 73818 | 73829 | 82000 |
| core 패키지 0.7.0 후보 | 미측정 | 12155 | 13600 |
| UI 패키지 0.6.0 후보 | 미측정 | 미측정 | 31500 |

첫 JS는 Next의 rootMainFiles와 라우트별 entryJSFiles의 합집합입니다. 오류 경계도 포함하며 파일별 gzip 크기를 더합니다. 패키지는 npm pack --dry-run으로 얻은 압축 크기입니다. pnpm lint의 tools/boundaries.mjs는 허용한 클라이언트 진입점 4개, 포매팅 후 총 332줄(상한 335), 런타임 의존 그래프 12개 모듈(상한 13)을 검사합니다. 줄 수와 모듈 수도 10% 여유를 올림하고, 외부 패키지는 그래프의 끝으로 계산합니다.

| Chromium 3회 중앙값 | TTFB ms | LCP ms | CLS | TBT ms | gzip 바이트 | 첫 대기 화면 ms | 실패 ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Windows / | 11.7 | 92 | 0 | 0 | 180831 | — | — |
| Windows /account | 9.3 | 96 | 0.0096 | 0 | 183074 | — | — |
| Windows / 상류 정지 | 9.2 | 96 | 0 | 0 | 180869 | 34 | 3019 |
| Ubuntu CI / | 20.8 | 160 | 0 | 0 | 180837 | — | — |
| Ubuntu CI /account | 16.7 | 128 | 0.0096 | 0 | 183079 | — | — |
| Ubuntu CI / 상류 정지 | 10.4 | 128 | 0 | 0 | 180874 | 45.8 | 3014 |
| 상한 | 800 | 2500 | 0.1 | 200 | 홈 199000, 계정 202000 | 1000 | 4000 |

각 탐색은 새 브라우저 컨텍스트에서 시작합니다. 이슈의 시간·레이아웃 한도를 적용하고 3초 상류 제한에는 첫 화면 예산 1초를 더합니다. 정지 시 매회 대기 화면이 실패 전에 보이고 최소 2.9초 후 실패하는지도 검사합니다. 전송량은 응답별 본문을 동일한 gzip 설정으로 다시 압축한 합계입니다. PerformanceObserver로 네트워크 유휴까지 입력 없는 레이아웃 이동을 누적하고, 첫 콘텐츠 페인트 이후 긴 작업에서 50ms를 초과한 시간을 더해 실험실 TBT를 추정합니다. 운영 사용자 지표와 별도로 해석합니다.

## 포맷과 복잡도 검사

`pnpm format`으로 oxfmt를 적용하고 `pnpm format:check`로 확인합니다. Markdown, 잠금 파일, 계약 원본과 생성된 API 선언은 포매팅에서 제외합니다. 계약은 `pnpm api:generate`로 갱신합니다.

`pnpm check`는 포맷과 일반 린트를 검사한 뒤 빌드 결과를 사용해 `pnpm lint:types`를 실행합니다. 별도로 실행할 때는 먼저 `pnpm build`를 실행합니다. TypeScript의 미처리 Promise, void 콜백에 전달한 비동기 함수, 불필요한 await와 조건문은 오류입니다. 브라우저 검사는 `pnpm test:e2e`로 실행합니다.

`apps`와 `packages`의 TypeScript 기본 상한은 파일 220줄, 함수 60줄(빈 줄과 주석 제외), 순환 복잡도 12, 중첩 4단계, 인자 5개입니다. 기존 계정 화면과 훅, 업무 전달·재시도, 브라우저 요청 함수는 포매팅 후 측정한 값에 맞춰 `.oxlintrc.json`의 파일별 상한으로 관리합니다. 새 파일은 기본값을 따릅니다. 기존 함수가 작아지면 해당 상한도 낮춥니다.

core 0.7.0과 UI 0.6.0 후보부터 LICENSE와 NOTICE를 포함해 두 압축본의 상한을 각각 4,500바이트 늘렸습니다. UI 0.6.0의 Windows 측정값 24,682바이트는 라이선스 파일을 추가하기 전 수치입니다. 0.5.0의 CI 측정값은 23,884바이트입니다. npm에서 내려받은 실제 게시본은 23,966바이트입니다. 게시된 0.3.0은 18,968바이트이며 버튼, 상태 표시, 입력, 대화상자와 알림 옵션만큼 늘었습니다. 단독 서브패스는 gzip 기준 table 1,687, toast 1,345, dialog 2,022, select 601바이트이고 상한은 각각 1,830, 1,470, 2,130, 670바이트입니다. React를 외부로 둔 esbuild 단독 서브패스 gzip 측정은 `tests/component-budget.test.mjs`에서 검사합니다. 기존 라우트 예산과 앱 전용 클라이언트 상한은 유지합니다. UI까지 합친 진입점 14개, 1,589줄, 모듈 50개에 대해 상한은 각각 14개, 1,730줄, 50개입니다.

## 구매 승인 예제 검증

기본 빌드는 승인 화면 대신 404 모듈을 연결합니다. 기본 전체 JS는 gzip 228,758바이트, 최대 조각은 73,807바이트입니다. 기존 화면의 클라이언트 그래프 상한은 4개, 335줄, 13개 모듈입니다. 별도로 승인 화면과 오류 경계 2개와 UI 진입점 8개까지 전체 그래프에 포함합니다. 차트 단독 크기는 선 그래프 117,004바이트, 전체 139,565바이트입니다.

빌드와 실행 양쪽에 EXAMPLE_APPROVALS=1을 설정합니다. API_ORIGIN은 Spring 원점, WORKFLOW_WEB_ORIGIN은 브라우저의 정확한 원점입니다. Spring에서 PostgreSQL 승인 예제를 활성화하고 조직에 역할을 부여한 다음 계정 로그인 후 /examples/approvals?org=조직ID 를 엽니다. CSV는 정산 작업이 done이 되면 같은 출처에서 스트리밍합니다. 날짜 필터는 상류의 UTC 일자 경계를 따릅니다. 24h는 양 끝이 속하는 날짜를 포함합니다. 통계는 불러온 행 기준이며 통화별 최소 단위로 분리합니다.

승인 빌드 후 pnpm exec playwright test --config playwright.approvals.config.mjs 로 별도 검사합니다. 모의 상류와 실제 Next 서버를 사용합니다. 개발 서버의 HTTP 쿠키 제한을 고려해 테스트에서만 세션 쿠키를 전달합니다. 구매 승인 계약은 백엔드 spring/contract/approvals.json을 contracts/approvals.json으로 복사한 후 pnpm api:generate 로 갱신합니다. 이 문서는 기본 Spring 계약과 분리합니다.

승인 화면의 Chromium 새 컨텍스트 3회 중앙값은 로컬에서 LCP 84ms, CLS 0, TBT 0ms, gzip 전송량 328,721바이트였습니다. 상한은 각각 2,500ms, 0.1, 200ms, 361,000바이트입니다. 차트와 대체 표가 나타난 후까지 모든 응답의 압축 크기를 합칩니다.

관리자만 조직 구성원 표를 볼 수 있습니다. 구성원 API는 같은 조직의 계정 ID와 역할만 반환하며, 커서는 마지막 계정 ID입니다. 승인 역할을 지정할 때 approval_member.actor에는 사용자명 대신 workflow_account.id를 사용합니다. 감사 이력과 구성원 표에서 더 보기로 다음 페이지를 읽습니다.

KPI 카드는 불러온 요청 중 각 상태의 전체 건수를 표시합니다. 추세선은 가장 최근 등록일을 포함한 UTC 7일 동안의 등록일별 건수이며 요청이 없는 날은 0으로 표시합니다. 보조 기술에도 날짜별 수치를 제공합니다.
