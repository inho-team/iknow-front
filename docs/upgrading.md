# 생성 프로젝트에 원본 변경 적용

1. 생성된 README의 양쪽 기준 커밋, 트리, 패키지 버전과 확인된 태그를 보관합니다. 스테이징 변경이 포함된 트리는 원격에 없을 수 있으므로 생성 시점 파일과 원본 로컬 트리를 별도 보존합니다. 원본 수정은 자동으로 반영되지 않습니다.
2. 원본 저장소에서 검토할 커밋을 가져옵니다. `git diff <기록한-트리> <목표-커밋> -- packages apps/example contracts tools tests docs .github/workflows/check.yml`로 변경을 확인합니다. 트리가 없으면 보존한 생성본을 기준으로 비교합니다. 보안 패치는 관련 의존성과 잠금 파일도 확인합니다.
3. 서비스의 별도 브랜치에서 packages와 pnpm-lock.yaml을 먼저 적용합니다. contracts/openapi.json, upstream.openapi.json과 생성 타입, 앱에서 사용하는 BFF·기능 코드, 테스트와 도구 순으로 충돌을 검토합니다. 서비스 고유의 화면·약관·환경 변수는 유지합니다. Spring 코드는 backend에서 별도로 비교하고 원본 check.yml의 Spring fixture 태그와 SHA-256을 서비스 CI에도 함께 반영합니다. 생성본에 CI가 없으면 verify.sh의 로컬 JAR로 먼저 검사합니다.
4. [버전별 이전 안내](upgrading/0.7.0.md)와 폐기 API를 확인하고 frontend에서 pnpm api:generate, pnpm check, pnpm size를 실행합니다. 루트에서 ./verify.sh로 전체 검사를 통과하면 새 기준과 검증 결과를 README에 추가합니다. 실패하면 변경 브랜치 적용을 중지하고 기존 빌드와 잠금 파일을 복구합니다.
