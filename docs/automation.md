# 신규 프로젝트와 호환성 검사

1. JDK 17과 Node.js 24, pnpm 10.32.1을 설치하고 두 저장소에서 사용할 변경을 커밋하거나 스테이징합니다.
2. 프런트엔드 루트에서 `node tools/create.mjs "../새 프로젝트" ../iknow-back`을 실행합니다. 두 Git 인덱스에서 프로젝트 파일을 내보내며 기존 디렉터리를 덮어쓰지 않습니다. 스테이징하지 않은 변경은 제외합니다. 환경 파일과 개인 키는 Git에 추가하지 않습니다.
3. 새 디렉터리의 `./verify.sh`로 로컬 Maven 후보를 만들고 Next.js 빌드 후 Chromium·Firefox·WebKit을 설치하고 pnpm test:e2e와 실제 Spring·H2 연동을 검사합니다. Linux에서 시스템 라이브러리가 없다면 frontend에서 pnpm install --frozen-lockfile 후 pnpm exec playwright install-deps chromium firefox webkit으로 준비합니다. backend/docs에는 spring.md와 spring-modules.md가 포함됩니다. 소스 트리 식별자는 새 README에 기록합니다. 기본 예제는 외부 배포 자격 증명을 복사하지 않습니다.

## 공개 API 변경

로컬 OpenAPI 변경 시 packages/core/src/contracts.ts의 zod 스키마도 갱신합니다. 생성 파일은 도구로 갱신하고 pnpm check로 생성본과 contract-types.ts의 모든 요청·응답 모델 비교를 확인합니다. Spring과 브라우저 응답을 각각 검사합니다.

[Spring 명세 사본](../contracts/upstream.openapi.json)은 [iknow-back](https://github.com/inho-team/iknow-back)의 OpenAPI 3.1.0, API 버전 1.0.0입니다. CI는 고정한 사본을 사용하므로 백엔드 저장소 접근 권한이 필요 없습니다.

1. 백엔드에서 두 Boot 버전의 검사가 통과한 커밋을 선택하고 spring/contract/openapi.json을 contracts/upstream.openapi.json으로 그대로 복사합니다. 이 문서의 출처와 버전을 함께 갱신합니다.
2. BFF에서 노출할 필드를 검토합니다. Spring은 로그인에 HTTP 200과 token, expiresIn을 반환합니다. BFF는 오류 본문에서 detail, instance, requestId와 필드별 message를 제외합니다. 오류 본문이 없거나 허용 크기·형식을 벗어나면 HTTP 상태만 전달합니다.
3. `pnpm api:generate`로 api.d.ts와 upstream.d.ts를 함께 갱신합니다. `pnpm check`는 두 생성본과 zod 타입을 대조합니다. 3.0.3에서 3.1.0으로 전환할 때만 기존 응답과 헤더를 보존하면서 Problem 오류 선언을 추가할 수 있습니다.

브라우저가 호출하는 BFF의 계약은 [OpenAPI](../contracts/openapi.json)로 관리합니다. 로그인은 보안 쿠키를 설정하고 HTTP 204를 반환합니다. Spring의 세션 토큰은 브라우저에 전달하지 않습니다. Spring에 직접 로그아웃을 요청하면 토큰 없이도 204를 반환합니다. BFF는 쿠키가 없거나 형식이 잘못되면 Spring을 호출하기 전에 빈 401 응답을 반환합니다. 쓰기 요청은 같은 출처에서 JSON으로 보내며 본문은 4096바이트 이내로 제한합니다.

`pnpm api:generate`로 타입을 갱신하고 `pnpm check`를 실행합니다. PR은 기준 브랜치에 기존 계약이 있으면 기존 경로·메서드·스키마·인증 선언의 변경을 차단합니다. 새 경로와 별도 스키마를 추가할 수 있습니다. 기존 선언의 설명 변경도 검토 대상으로 처리하므로 호환되지 않는 변경은 새 버전의 경로로 제공합니다. 실제 연동 검사에서 메모와 작업 및 보고서 응답 필드를 대조합니다.

## 실패와 복구

BFF는 프로세스별로 각 리소스의 동시 요청을 32개까지 허용합니다. 3초 안에 GET의 502·503·504만 한 번 재시도합니다. Retry-After가 있거나 사용자가 취소하면 중단합니다. 쓰기는 자동 재전송하지 않습니다. 연속 5회 실패하면 10초 동안 해당 리소스의 호출을 막습니다. 그 뒤 첫 호출 한 건의 결과로 복구 여부를 판단합니다.

`WORKFLOW_TELEMETRY=1`로 요청 ID, 추적 ID, 소요 시간, 시도 횟수와 상태를 기록합니다. 시도 횟수가 0인 503은 동시 요청 한도 또는 회로 차단 상태를 확인합니다. 백엔드 observe 프로필의 trace.id와 대조합니다. 429에는 Retry-After를 따릅니다.

CI에서는 로컬 H2에 8개씩 80번 저장해 중복 결과와 p95를 확인합니다. 초기 회귀 기준은 1,500ms입니다. 초과하면 실행기 부하와 연결 풀 대기부터 확인합니다. 이 수치는 운영 SLA와 별도로 관리합니다.
