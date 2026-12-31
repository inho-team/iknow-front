# 패키지 이전 안내

- 대상 패키지, 이전 버전, 대상 버전과 발행 여부를 적습니다.
- 지원하는 최소 Node.js 버전과 Next.js·React 범위, 피어·런타임 의존성 변화를 적습니다.

| 항목 | 기존 import·호출 | 변경 후 import·호출 | 조치 및 제거 예정 버전 |
| --- | --- | --- | --- |
| API | | | |
| 오류 code | | | |
| CSS 토큰 | | | |

비호환 변경마다 CHANGELOG와 이 문서에 동일한 줄을 추가합니다. 형식은 `BREAKING 패키지키 버전 진입점:이름`입니다. 키는 core 또는 ui이며 이름은 contracts/package-api.json에서 확인합니다.

설치 가능한 버전을 npm view로 확인하고 `npm install --save-exact 패키지@버전`의 실제 명령을 적습니다. 후보는 로컬 tgz를 사용합니다. pnpm check, pnpm size, pnpm test:e2e와 pnpm test:spring 결과 및 복구할 잠금 파일을 기록합니다.
