# 출시 점검

출시 PR에 아래 증거와 해당하지 않는 항목의 사유를 기록합니다.

| 점검 | 확인 및 증거 |
| --- | --- |
| 계정과 개인정보 | apps/example/app/terms와 privacy의 예시를 실제 약관과 처리방침으로 교체합니다. 보유 기간과 계정 삭제 연락처 또는 경로가 없으면 출시를 보류합니다. pnpm test:e2e로 가입 동의와 링크를 검사합니다. |
| 로그 | features/workflows/server.ts와 app/error.tsx에서 계정·본문·쿠키 및 오류 원문이 노출되지 않는지 확인합니다. |
| 쿠키와 분석 | __Host-iknow는 로그인 유지용 필수 쿠키입니다. 예제는 분석 도구와 선택 쿠키를 사용하지 않아 별도 배너를 두지 않습니다. 도구를 추가할 때 동의 방식을 다시 검토합니다. |
| 헤더 | apps/example/proxy.ts의 요청별 nonce, frame-ancestors와 next.config.mjs의 권한 제한, poweredByHeader를 확인합니다. HTTPS 배포 주소에서 curl -I로 HSTS를 포함한 실제 헤더를 기록합니다. |
| 자사 패키지 | core와 UI의 license가 Apache-2.0인지 확인합니다. 압축본의 LICENSE와 NOTICE는 저장소 원본과 일치해야 합니다. |
| 의존성 | pnpm licenses list --json 과 tools/licenses.mjs 결과를 확인합니다. 허용 목록은 현재 개발·배포 의존성 기준이며 재배포 대상의 고지와 소스 제공 의무는 별도 검토합니다. 번들 글꼴과 아이콘은 현재 없으며 추가 시 라이선스를 동봉합니다. |
| 글꼴 | 시스템 글꼴을 우선합니다. 추가 시 next/font 자체 호스팅, display: swap, 필요한 굵기만 포함하고 첫 화면에 필요한 파일만 preload합니다. |
| 이미지 | next/image의 width·height 또는 고정 비율과 sizes를 지정하고 첫 화면 외 이미지는 지연 로드합니다. |
| 캐시 | 해시가 있는 /_next/static 자산의 장기 immutable 캐시와 동적 HTML의 no-store를 실제 응답에서 확인합니다. |
| 성능 | pnpm size와 Chromium 정상·정지 측정값을 [예산](development.md#프런트-성능-예산)과 비교합니다. |
| 호환성 | pnpm api:check 결과와 두 package.json, 설치 문서, CHANGELOG를 대조합니다. 비호환 변경은 minor 인상, 폐기 기간, BREAKING 항목과 [템플릿](upgrading/0000-template.md)으로 작성한 해당 버전 안내 링크를 요구합니다. |
| 검증 | pnpm check, pnpm test:e2e의 오류 경계·오프라인·타임아웃 복구, pnpm test:spring 결과와 CHANGELOG를 첨부합니다. [클라이언트 롤백](operations.md)도 리허설합니다. |
