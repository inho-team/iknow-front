# 에이전트 가드레일 Hook

`tools/agent-guard.mjs` 하나가 git hook(Codex·Claude Code·사람 공통)과 Claude Code hook의 원본입니다. `ino-team/pitter`의 `scripts/agent-guard.mjs`와 같은 스크립트이며, 저장소 포매터(oxfmt)에 맞춘 줄바꿈만 다릅니다. 외부 의존성이 없고 파일을 고치지 않으며, 막거나 알리기만 합니다.

## 클론마다 한 번 활성화

```sh
git config core.hooksPath .githooks
```

Claude Code는 `.claude/settings.json`을 스스로 읽습니다. `PreToolUse`는 Write/Edit/Bash를 막고, `PostToolUse`는 편집한 파일에 경량 검사를 돌립니다.

## 차단 대상

- `.env`, `.env.*`(`.env.example`, `.env.sample`, `.env.template`는 허용), 개인키·서명 파일(`*.pem`, `*.key`, `*.p8`, `*.p12`, `*.pfx`, `*.jks`, `*.keystore`, `*.mobileprovision`), `google-services.json`, `GoogleService-Info.plist`, `push-keys/`, SSH 개인키, 로컬 SQLite 파일(`*.db`, `*.sqlite*`)
- `main`·`master` 직접 push, hook 우회(`--no-verify`, `git commit -n`, `-c core.hooksPath=...`, `.git/hooks` 쓰기)
- 스테이징한 추가 줄과 Write/Edit 내용에 들어간 흔한 비밀 값 형태(개인키 블록, AWS·GitHub·Slack·Google·API 토큰)
- 이 저장소에는 버전별 SQL 마이그레이션 파일이 없어 마이그레이션 검사는 자동으로 건너뜁니다.

## 변경 뒤 경량 검사

바뀐 파일만 검사합니다. `oxlint`(저장소 `lint` 스크립트가 `--deny-warnings`를 쓰므로 같은 옵션), `oxfmt --check`(저장소 `format:check`와 같은 도구), `apps/example`·`packages/core`·`packages/ui`를 건드리면 `node tools/boundaries.mjs`도 돌립니다. 필요한 도구가 설치되지 않았으면 안내만 남기고 건너뜁니다. 전체 검사는 CI의 `pnpm check`가 담당합니다.

## 예외

- 예시 환경 변수 템플릿과 실제 키가 아닌 테스트 자리표시자는 허용합니다.
- 긴급 우회만: `AGENT_GUARD_SKIP=1 git commit ...`. 커밋 메시지나 PR에 이유를 남기고, 비밀 값이나 main push에는 쓰지 않습니다.

관련 문서: [보안 대응](../docs/security.md), [개발 및 오류 수정 기준](../docs/development.md)
