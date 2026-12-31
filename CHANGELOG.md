# 변경 기록

## 미출시

### 추가
- [UI 0.3.0 후보](docs/upgrading/0.3.0.md)에 사용자·관리자 셸, 기간 필터, KPI와 선택적 Recharts 차트를 추가했습니다. 구매 승인 예제는 EXAMPLE_APPROVALS=1로 빌드하고 실행할 때만 열립니다.
- UI 0.3.0 후보에 레이아웃, 표, 대화상자, 탭, 선택, 알림, 로딩 서브패스를 추가했습니다.
- Spring 명세와 BFF 명세에서 각각 타입을 생성하고 zod 모델과 비교합니다.
- core에 Result, readBffResult, AsyncState와 브랜드 ID 파서를 추가했습니다.
- core에 zod 계약 스키마를 추가하고 예제의 모듈 의존성과 BFF 입출력을 검사합니다.
- core 0.5.0 후보는 [0.5.0 안내](docs/upgrading/0.5.0.md)에 따라 zod 런타임 의존성, contracts·ids 진입점과 결과 타입을 포함합니다.
- core 0.4.0 후보 단계에서 요청 메서드, JSON 본문, Retry-After와 Permissions-Policy 옵션을 추가했습니다. [0.4.0 안내](docs/upgrading/0.4.0.md)를 확인합니다.
- UI 0.2.0 후보에 테마, 모션 감소, 공통 상태 컴포넌트를 추가했습니다.

### 변경
- 예제에 가입 동의, 요청별 CSP, 계정 오류 안내와 제외 확인 절차를 적용했습니다.
