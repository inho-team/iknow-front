# @inho-team/iknow-front

React와 Next.js 서비스에서 필요한 기능만 가져다 쓰는 ESM 라이브러리입니다. 공개 npm의 게시 버전은 core 0.5.0, UI 0.3.0이고 현재 소스는 core 0.6.0 후보와 UI 0.5.0 후보입니다. core는 zod를 런타임 의존성으로 설치합니다. UI의 React 피어 의존성은 ^19.0.0입니다.

| 가져올 경로 | 용도 |
| --- | --- |
| `@inho-team/iknow-front/browser` | 같은 출처의 `/api/v1/` 또는 서비스가 지정한 경로에서 JSON을 읽고 서비스가 제공한 함수로 응답을 해석합니다. 실패하면 `BffError`를 발생시킵니다. |
| `@inho-team/iknow-front/headers` | MIME 타입 추측 방지와 리퍼러 정책에 대한 기본 응답 헤더 두 개와 선택적인 Permissions-Policy를 제공합니다. |
| `@inho-team/iknow-front` | 서버에서 `readReadiness`로 백엔드의 `GET /ready`를, `readHealth`로 `GET /health`를 확인합니다. |

두 함수는 기본적으로 HTTP 성공 응답의 JSON에 `status: "ok"`가 있을 때 `"ok"`를 반환합니다. 응답에 문제가 생기면 `HealthReadError`를 발생시키며, 백엔드에 대한 요청과 본문 확인은 3초로 제한합니다. 오류의 `code`에는 `READINESS_HTTP` 같은 [오류 코드](development.md#검사-결과를-읽는-예)가, `status`에는 상류의 HTTP 상태가 들어 있습니다.

세 번째 인자에 `{ requireOkStatus: true }`를 지정하면 HTTP 200만 허용합니다. Next.js 예제는 준비 상태를 조회할 때 이 옵션을 사용합니다.

두 번째 인자로 `fetch`를, 세 번째 인자로 `{ requestId }`를 줄 수 있습니다. `requestId`는 백엔드에 `X-Request-Id`로 전달되며, `REQUEST_ID_PATTERN`(영문자·숫자로 시작하는 128자 이하의 `A-Z a-z 0-9 . _ : -`)에 맞지 않으면 요청 전에 `TypeError`를 발생시킵니다. 백엔드가 `iknow-back-web-mvc`의 요청 ID를 켜면 같은 값이 Spring 로그와 문제 응답의 `requestId`에 남습니다.

[공개 npm에서 설치](usage.md#기존-서비스에-설치하기)합니다. 이전 버전에서 올릴 때는 [0.4.0의 요청·오류 옵션](upgrading/0.4.0.md), [0.5.0의 계약·식별자 및 결과 타입](upgrading/0.5.0.md), [0.6.0의 경로 접두사](upgrading/0.6.0.md)를 확인합니다.

React 이벤트 핸들러나 기존 데이터 조회 함수에서 필요한 항목을 가져옵니다.

```ts
import { readBffJson } from '@inho-team/iknow-front/browser';

const online = await readBffJson('/api/v1/health', body =>
  typeof body === 'object' && body !== null && 'online' in body && body.online === true
);
```

`readBffJson`의 네 번째 인자로 `signal`과 `timeoutMs`(기본 5000)를 지정할 수 있습니다. 호출자가 `signal`을 취소하면 취소 사유를 그대로 다시 발생시키므로, 새 검색이 이전 검색을 대체할 때 실패 화면을 표시하지 않을 수 있습니다. 오류 응답의 본문을 읽는 중에도 호출자의 취소 사유와 시간 초과를 구분합니다. 본문 판독이 끝난 HTTP 오류는 `BFF_HTTP`로 처리합니다.

| `code` | 의미 | 함께 제공하는 값 |
| --- | --- | --- |
| `BFF_HTTP` | BFF가 성공이 아닌 HTTP 상태를 반환했습니다. | `status`. 응답이 `application/problem+json`이면 `problem`에 `type`, `title`, `status`, `detail`, `code`, 필드별 `errors`를 담습니다. |
| `BFF_JSON` | 성공 응답을 JSON으로 읽을 수 없습니다. | `cause` |
| `BFF_NETWORK` | 응답을 받지 못했습니다. | `cause` |
| `BFF_TIMEOUT` | `timeoutMs` 안에 응답이나 본문을 받지 못했습니다. | `cause` |

```ts
import { BffError, readBffJson } from '@inho-team/iknow-front/browser';

try {
  const items = await readBffJson('/api/v1/items?q=' + encodeURIComponent(query), decodeItems, fetch, { signal });
} catch (error) {
  if (signal.aborted) return;
  if (error instanceof BffError && error.problem?.code === 'VALIDATION_FAILED') showFieldErrors(error.problem.errors);
}
```

### 경로 접두사와 공통 헤더

core 0.6.0부터 네 번째 인자의 `pathPrefix`로 허용할 경로를 바꿀 수 있습니다. 기본값은 `/api/v1/`입니다. 호출마다 반복하지 않도록 서비스에서 함수 하나로 감쌉니다.

```ts
import { readBffJson, type BffReadOptions } from '@inho-team/iknow-front/browser';

const send: typeof fetch = (input, init) => {
  const headers = new Headers(init?.headers);
  headers.set('X-Requested-By', 'web');
  return fetch(input, { ...init, headers });
};

export const readApi = <T>(path: string, decode: (body: unknown) => T, options?: BffReadOptions) =>
  readBffJson(path, decode, send, { ...options, pathPrefix: '/api/' });

await readApi('/api/items/1', decodeItem, { method: 'PATCH', json: { title } });
```

- 접두사는 `/api/`처럼 `/`로 시작하고 끝나야 합니다. 경로 조각에는 영문자, 숫자와 `.`, `_`, `~`, `-`만 쓸 수 있습니다. `/` 하나, `//host/`, `..`, 퍼센트 인코딩, 쿼리가 있으면 요청 전에 `BFF_PATH` 메시지의 `TypeError`가 발생합니다.
- 호출 경로는 정규화한 뒤에도 같은 출처와 접두사 안에 있어야 합니다. `%2F`와 `%5C`를 구분자로 해석했을 때 접두사를 벗어나는 경로도 거절합니다. `/api/items/a%2Fb`처럼 접두사 안에 머무는 값은 그대로 보냅니다.
- `pathPrefix`에는 코드에 적은 상수를 사용합니다. 사용자 입력이나 응답에서 받은 값을 넣지 않습니다.
- 인증 헤더나 `Idempotency-Key`처럼 서비스마다 다른 헤더는 세 번째 인자로 넘기는 함수에서 추가합니다. 이 함수는 받은 `init`의 `signal`, `redirect`, `credentials`를 유지해야 합니다.

문제 응답의 `detail`과 필드 메시지는 BFF가 사용자에게 보여도 되는 문구로 만든 경우에만 화면에 표시합니다. 오류 메시지에는 쿼리 문자열과 응답 원문을 넣지 않습니다.

Next.js에서는 아래 설정을 서비스의 기존 `headers()` 반환값에 합칠 수 있습니다. 인증·인가와 서비스별 콘텐츠 보안 정책은 애플리케이션에서 결정합니다.

```js
import { standardWebHeaders } from '@inho-team/iknow-front/headers';

export default {
  async headers() {
    return [{ source: '/:path*', headers: standardWebHeaders() }];
  },
};
```

### 예제 업무 BFF의 오류 전달 범위

업무 API는 4xx 응답 중 application/problem+json 형식이며 대문자 code가 있는 본문을 최대 4096바이트까지 읽습니다. type, title, status, code와 errors의 field·code만 전달합니다. detail, instance, 필드 메시지와 추가 속성은 제외합니다. 크기 초과, 형식 오류, HTTP 상태와 본문 status 불일치 또는 5xx이면 본문을 비우고 HTTP 상태를 유지합니다. 429와 503의 유효한 Retry-After는 본문과 무관하게 전달합니다.

조회 경로의 HEAD는 GET과 같은 인증을 적용하고 Origin이나 요청 본문을 요구하지 않습니다. 응답에는 본문을 넣지 않습니다.

## 계약 검증

core 0.5.0의 `@inho-team/iknow-front/contracts`는 zod 스키마를 제공합니다. 예를 들어 `readBffJson('/api/v1/health', HealthSchema.parse)`로 성공 본문을 검증합니다. 입력은 정의되지 않은 필드를 거부하고 응답은 선언된 필드만 사용합니다. 예제 BFF는 상류 성공 응답 계약이 깨지면 BFF_CONTRACT를 기록하고 본문 없이 502를 반환합니다.

## 오류와 식별자

browser의 readBffResult는 readBffJson과 같은 인자를 받습니다. 성공하면 ok와 data를, BffError가 발생하면 ok가 false인 값과 error를 반환합니다. 취소 사유와 그 밖의 예외는 그대로 던집니다. settled는 결과를 AsyncState의 success 또는 error 상태로 변환합니다. 요청 전에는 idle, 진행 중에는 loading을 사용합니다.

ids에서 parseOrganizationId, parseNoteId, parseJobId, parseStrongETag, parseIdempotencyKey를 가져와 Result의 ok를 확인한 뒤 data를 사용합니다. newIdempotencyKey는 새 작업마다 한 번 생성해 재시도에 재사용합니다. 계약의 ID 필드는 검증 후 브랜드 타입이 됩니다. readOrStartReport 예제는 기존 호출자와의 호환을 위해 반환 형식과 예외 규칙을 유지합니다.
