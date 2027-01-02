# iknow-front

Next.js 16과 React 19 기반의 예제 앱은 공통 `readReadiness` 함수로 백엔드가 요청을 처리할 준비가 됐는지 확인합니다. 결과는 첫 화면과 다시 확인 기능에 반영됩니다.

기존 서비스에는 [선택형 라이브러리](library.md)를 의존성으로 추가합니다. 예제 앱 전체가 필요한 새 서비스는 GitHub의 **Use this template**로 저장소를 생성할 수 있습니다. 예제 앱에서 제품 개발을 시작하고, 공통 기능을 개선하면 저장소 관리자에게 원본 저장소의 변경을 요청합니다. 템플릿에서 만든 서비스에는 이후 변경 사항이 자동 병합되지 않습니다.

예제 상태 화면은 서비스 간에 재사용할 수 있는 [iKnow UI 키트](ui-kit.md)로 구성합니다.

## 기존 서비스에 설치하기

이 소스와 core 0.7.0, UI 0.6.0 후보부터 Apache-2.0을 적용합니다. 기존 npm 배포본의 사용 조건은 변경하지 않습니다. [라이선스 전문](../LICENSE)과 [고지](../NOTICE)를 확인합니다.

공개 npm에 core 0.6.0과 UI 0.5.0이 게시돼 있습니다. 로그인이나 별도 레지스트리 설정 없이 소비 프로젝트에서 필요한 패키지만 설치합니다.

```sh
npm install --save-exact @inho-team/iknow-front@0.6.0
npm install --save-exact @inho-team/iknow-ui@0.5.0
```

UI 0.5.0에는 따로 게시하지 않은 UI 0.4.0 후보의 변경도 포함됩니다. core 0.7.0과 UI 0.6.0은 아직 게시되지 않은 후보입니다. 이전 버전에서 올릴 때는 [0.4.0](upgrading/0.4.0.md), [0.5.0](upgrading/0.5.0.md), [0.6.0](upgrading/0.6.0.md), [0.7.0](upgrading/0.7.0.md) 안내를 순서대로 확인합니다.

설치할 수 있는 버전과 무결성 값은 다음 명령으로 확인합니다. `0.0.0-stage`는 서비스에 설치하지 않습니다.

```sh
npm view @inho-team/iknow-front versions dist-tags --json
npm view @inho-team/iknow-front@0.6.0 version dist.integrity --json
```

패키지를 찾지 못하면 `npm config get @inho-team:registry`와 `npm config get registry`로 다른 레지스트리를 쓰고 있는지 확인합니다. 공개 npm 주소는 `https://registry.npmjs.org/`입니다.

배포 전에 후보를 소비 프로젝트에서 확인하려면 저장소 루트에서 `pnpm --filter @inho-team/iknow-front build`를 실행하고 `pnpm --filter @inho-team/iknow-front pack`으로 패키지를 만듭니다. 별도 프로젝트에서 출력된 `.tgz`를 설치한 다음 기본 경로, `/browser`, `/headers`, `/contracts`, `/ids`를 불러옵니다. 공개 npm에 같은 버전이 이미 있으면 배포된 아티팩트와 후보를 대조하고, 내용이 다른 후보에는 새 버전을 지정합니다.

## 실행과 검증

Node.js 24 이상과 pnpm 10.32.1을 사용합니다.

```sh
pnpm install --frozen-lockfile
pnpm check
pnpm start
```

브라우저에서 http://127.0.0.1:3000을 엽니다. 이 예제는 기본적으로 `http://127.0.0.1:3100`에서 Spring Boot에 연결합니다. Spring Boot를 다른 주소에서 실행했다면 해당 주소를 Next.js 서버의 `API_ORIGIN`에 설정합니다. [Spring Boot 라이브러리와 소비 예제](https://github.com/inho-team/iknow-back/blob/main/docs/spring.md)

서버 환경 변수는 [`apps/example/.env.example`](../apps/example/.env.example)에 정리했습니다. `API_ORIGIN`에는 경로 없는 절대 `http(s)` 주소를 지정합니다. 경로, 쿼리 또는 프래그먼트가 있으면 시작할 때 값을 노출하지 않고 `API_ORIGIN_COMPONENTS` 경고를 남깁니다. 상태 확인은 주소의 루트에서 `/ready`를 요청합니다. 서버는 시작할 때 `instrumentation.ts`에서 두 값을 검사하고, 잘못된 값이나 운영 모드의 기본 주소 사용을 로그에 남깁니다.

기본 확인 경로는 백엔드의 `GET /ready`입니다. 백엔드를 먼저 업데이트한 뒤 프론트엔드를 적용합니다. `/health`만 제공하는 이전 백엔드에 연결하는 동안에는 Next.js 서버에 `API_HEALTH_MODE=liveness`를 지정합니다. 백엔드 전환을 마치면 설정을 지우거나 `readiness`로 바꿉니다.

## 공통 기능 추가

재사용할 기능은 `packages/core/src`에 구현하고 공개 API는 `index.ts`에서 내보냅니다. `apps/example`은 workspace 패키지 이름으로 가져오는 소비 예제입니다. 외부 프로젝트에 적용하기 전에는 이 예제와 `tests`에서 정상·실패 동작을 검증합니다. 기존 조직의 공통 모듈은 [service-kit](https://github.com/inho-team/service-kit)에서 먼저 확인합니다.

저장소 관리자가 공개 API 호환성, 의존성 패치와 구조 개선을 담당합니다. 호환성이 바뀌는 PR에는 영향받는 호출부와 교체 예시를 적습니다. [보안 대응 절차](security.md)

## Next.js BFF 표준

첫 화면은 App Router의 Server Component가 서버 전용 함수 `getServiceHealth()`를 호출해 그립니다. 사용자가 **다시 확인**을 누르면 Client Component가 같은 출처의 `GET /api/v1/health`를 호출합니다. Route Handler와 첫 렌더링이 같은 함수를 사용하므로 서버가 자신에게 HTTP 요청을 보낼 필요가 없습니다. [Next.js BFF 가이드](https://nextjs.org/docs/app/guides/backend-for-frontend)

| 경계 | 예제 위치 | 담당하는 일 |
| --- | --- | --- |
| 공용 설정 | 앱의 shared | 기능이나 라우팅에 의존하지 않습니다. 서버용 readApiOrigin을 공유합니다. |
| 라우팅 | `apps/example/app` | 페이지와 버전이 명시된 브라우저용 API를 연결합니다. |
| 화면 기능 | `apps/example/features/health` | 첫 화면에 필요한 데이터, 사용자 조작, 서버 전용 응답 변환을 한 기능 단위로 관리합니다. |
| 상류 통신 | `packages/core` | 준비 상태 `/ready`와 프로세스 상태 `/health`의 응답 형식과 타임아웃을 관리합니다. |

라우팅은 기능과 패키지 공개 진입점을 사용합니다. 기능은 다른 기능이나 라우팅을 가져오지 않습니다. core와 ui는 서로 또는 앱에 의존하지 않습니다. core 루트는 server.ts에서만 사용하며 클라이언트는 /browser 등 브라우저용 진입점을 사용합니다.

같은 Next.js 워커의 첫 렌더링과 상태 API는 상류 주소와 확인 모드가 같으면 진행 중인 조회 한 건을 공유합니다. BFF는 상류 조회마다 서버에서 UUID 요청 ID를 만들어 백엔드에 `X-Request-Id`로 보내고, 같은 값을 브라우저 응답 헤더와 서버 오류 로그(`requestId=`)에 남깁니다. 함께 처리한 응답의 ID는 같습니다. 브라우저가 보낸 `X-Request-Id`는 백엔드로 전달하지 않습니다. 성공·실패·3초 시간 초과 직후에는 결과를 보관하지 않으므로 다음 요청이 새로 확인합니다. 브라우저 계약은 정상일 때 HTTP 200과 `{"online":true}`, 연결 실패·시간 초과·계약 불일치일 때 HTTP 503과 `{"online":false}`입니다. 두 응답에는 `Cache-Control: no-store`를 보냅니다. 상류 주소와 인증 값은 서버 환경에서만 읽습니다. 인증이 필요한 기능은 Route Handler에서 세션과 입력을 확인하고, 백엔드에서 대상 리소스에 대한 권한을 다시 확인합니다.

Next.js의 파일 라우팅과 기능별 폴더로 화면을 구분합니다. 도메인 규칙과 트랜잭션, 영속화는 iknow-back에서 관리합니다.

## 예기치 않은 화면 오류와 없는 주소

예상한 백엔드 장애는 상태 화면이 HTTP 503 흐름으로 처리합니다. 렌더링 중 예기치 않은 오류가 나면 `app/error.tsx`가 제목으로 포커스를 옮기고 **다시 시도**를 제공합니다. 운영 빌드는 서버 오류 메시지를 숨기므로 화면에는 행동 안내만 표시하고, 콘솔에는 서버 로그와 대조할 `digest`만 남깁니다. 루트 레이아웃의 오류는 `app/global-error.tsx`, 없는 주소는 `app/not-found.tsx`가 HTTP 404로 처리합니다. 응답에서 `X-Powered-By` 헤더는 제거합니다.

## 저장과 조회의 실패를 처리하는 예제

[TypeScript 예제](../apps/example/examples/workflows.mts)와 [실행 테스트](../tests/workflow-examples.test.mjs)는 아래 세 가지 패턴을 다룹니다. 예제에는 노트와 보고서용 Next.js Route Handler가 포함됩니다. 아래 설정으로 Spring API와 연결합니다.

| 상황 | 예제의 동작 | 서비스에서 연결할 계약 |
| --- | --- | --- |
| 저장 응답이 유실되거나 편집이 충돌합니다. | `createSaveAttempt`가 만든 함수를 다시 호출하면 최초 본문과 `Idempotency-Key`를 재사용합니다. `updateNote`는 `If-Match`에 조회 시점의 강한 ETag를 전달합니다. HTTP 412가 돌아오면 최신본을 조회해 제출한 초안과 함께 반환합니다. | BFF가 헤더와 HTTP 412를 전달합니다. Spring은 같은 키로 성공한 요청의 결과를 재사용하고, 저장 시점의 버전을 트랜잭션 안에서 확인합니다. 화면은 최신본과 초안을 함께 보여 주고 사용자가 다시 저장할지 결정하게 합니다. |
| 이전 검색 응답이 나중에 도착합니다. | `createLatestRequest`는 이전 요청에 취소 신호를 보내고 현재 요청의 결과나 실패만 화면에 반영합니다. 같은 검색어나 필터로 돌아와도 요청별로 구분합니다. | 조회 함수는 받은 신호를 `readBffJson`의 `signal` 옵션이나 `fetch`에 전달합니다. 화면을 벗어나거나 계정·작업 범위가 바뀌면 `cancel()`을 호출합니다. |
| 새로고침 뒤 비동기 작업을 이어받습니다. | `readOrStartReport`는 계정·보고서·작업별로 서버 작업 ID를 저장합니다. 작업 ID를 받지 못한 경우 같은 멱등 키로 생성 요청을 재시도합니다. 서버 작업 ID가 있으면 상태만 조회합니다. | 화면은 새 작업마다 `crypto.randomUUID()`로 `operationId`를 만들고 첫 요청 전에 새로고침 후에도 복원할 수 있게 보관합니다. Spring은 계정과 작업 키로 중복 생성을 막고, 작업 조회마다 소유권을 확인합니다. |

메모 수정과 충돌 후 재조회에서 응답 ID가 제출한 ID와 다르면 화면에 반영하지 않습니다. 이때 편집 화면은 초안을 유지해야 합니다.

보고서 작업 ID를 읽거나 저장할 수 없으면 같은 작업 키로 생성 결과를 받아 상태를 조회하고 성공 결과에 `storageUnavailable: true`를 포함합니다. 화면은 새로고침 후 복원이 제한될 수 있음을 알려야 합니다. 호출자는 최초 작업 키를 유지해야 하며, 서버에서 같은 키의 요청을 중복 처리하지 않는다는 전제가 필요합니다.

저장소 루트에서 `node --test tests/workflow-examples.test.mjs`로 샘플 동작을 확인합니다. 운영 코드에 적용할 때는 BFF와 Spring이 키를 전달하고 같은 작업을 한 번만 기록하는지 해당 서비스의 통합 테스트에서도 확인합니다.

### 사용자별 메모와 보고서 작업을 연결하는 방법

- Spring 독립 소비 예제에서 저장 구성을 선택하고 `example.workflows.enabled=true`를 설정합니다. 백엔드의 `docs/workflows.md`에 있는 토큰 저장 방식과 테이블 구성을 따릅니다.
- Next.js의 `API_ORIGIN`에는 Spring의 HTTPS 출처를 지정합니다. 로컬 루프백은 HTTP도 허용합니다. `WORKFLOW_WEB_ORIGIN`에는 브라우저가 사용하는 정확한 출처를 경로와 끝 슬래시 없이 지정합니다. 이 설정이 없으면 메모와 보고서 경로는 404를 반환합니다.
- 로그인 서비스에서 발급한 불투명 토큰은 `__Host-iknow` 쿠키에 저장합니다. Secure, HttpOnly, SameSite=Lax, Path=/를 설정하고 Domain은 지정하지 않습니다. Spring의 로그인 응답에서 토큰을 꺼내 BFF에서 쿠키로 설정합니다. 브라우저에는 본문 없이 204를 반환합니다. BFF는 브라우저의 쿠키 전체를 전달하지 않고 지정된 토큰을 Bearer 헤더로 보냅니다.
- 쓰기 요청은 지정한 출처와 일치해야 하며 JSON 본문은 4096바이트까지 허용합니다. 생성할 때는 Idempotency-Key를, 수정할 때는 If-Match를 전달합니다. 보고서의 reportId에는 본인 메모 ID를 사용합니다. Spring에서 `example.workflows.worker=true`를 켜면 완료 후 GET /api/v1/report-jobs/{id}/result에서 JSON 보고서를 받습니다.
- `pnpm check`는 모의 서버로 위 계약을 확인하고 npm 압축 파일을 빈 프로젝트에 설치해 공개 진입점을 호출합니다. 실제 연동은 빌드 후 `TEST_WORKFLOWS=1 SPRING_BOOT_JAR=/path/to/application.jar pnpm test:spring`으로 검사합니다. CI에서는 TEST_WORKFLOWS와 TEST_WORKFLOW_LOAD를 모두 활성화합니다. [운영 정책](operations.md)을 참고하세요.

### 계정과 조직

`/account`에서 로그인하고 조직을 만들 수 있습니다. 가입을 허용하려면 Spring의 `example.workflows.registration=true`를 설정합니다. 관리자만 구성원의 아이디로 조회자나 편집자 권한을 지정하거나 조직에서 제외할 수 있습니다. BFF는 Spring 로그인 응답의 `expiresIn`(초 단위 양의 정수)을 세션 쿠키의 `Max-Age`로 사용합니다. 값이 없거나 유효하지 않으면 쿠키를 발급하지 않고 502를 반환합니다. 로그아웃하면 서버 세션과 브라우저 쿠키가 폐기됩니다. 배포 시 HTTPS를 사용합니다.

조직 메모와 보고서 API에는 `X-Organization-Id`로 조직 ID를 보냅니다. 생략하면 개인 데이터만 다룹니다. GET /api/v1/organizations는 현재 계정의 조직과 역할을 반환합니다. 서버가 확인하는 접근 범위에는 조직 ID를 사용하며 브라우저가 보낸 역할이나 사용자 ID를 신뢰하지 않습니다.

## 버전 관리

0.x에서는 패키지별로 호환되지 않는 변경과 호환 기능 추가에 minor를 올리고 오류 수정에는 patch를 올립니다. 호환되지 않는 변경은 CHANGELOG에 BREAKING으로 명시합니다. 1.0 전까지 major는 예약합니다.

- export 삭제·이름 변경, 필수 인자 추가, 반환 타입 축소, 오류 code 추가·변경, CSS 토큰 이름 변경과 기존 BFF 계약 변경은 호환되지 않는 변경입니다. HTTP 계약은 별도 검사로 보호하므로 새 버전 경로를 도입합니다.
- 폐기 대상은 JSDoc에 @deprecated와 대체 API를 명시하고 CHANGELOG에 도입·제거 예정 버전을 기록합니다. 최소 한 minor 버전 동안 유지하고 그 다음 minor부터 제거합니다.
- pnpm build 후 pnpm api:check로 공개 타입과 CSS 토큰을 비교합니다. 선언이 달라지면 보수적으로 검토합니다. 호환되지 않는 변경은 minor를 올리고 CHANGELOG와 docs/upgrading/해당버전.md에 동일한 줄을 넣습니다. 예를 들어 `BREAKING core 0.6.0 ./browser:readBffJson`은 형식 예시입니다. 검토 후 `pnpm api:check --write`로 contracts/package-api.json을 갱신하고 pnpm check를 실행합니다. CI는 PR 기준 파일과도 대조합니다. 최초 도입 시에는 기준 브랜치와 packages 소스가 동일해야 합니다.
- package.json, CHANGELOG, 설치 문서와 [이전 안내](upgrading/0000-template.md)를 같은 PR에서 수정합니다. 변경이 없는 패키지는 버전을 유지합니다. 후보보다 낮은 버전으로 되돌리지 않습니다.
- 출시는 수동입니다. 공개 npm에 대상 버전이 없는지 확인한 뒤 승인된 커밋에서 패키지와 무결성을 대조합니다. 패키지별 태그 형식은 core-vX.Y.Z와 ui-vX.Y.Z입니다. 발행 담당자는 버전, 커밋, 태그가 실제 배포본과 같은지 확인합니다. 배포 전에 [변경 기록](../CHANGELOG.md)과 [출시 점검표](release-checklist.md)를 확인합니다.
