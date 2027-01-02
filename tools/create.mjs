import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const [destination, backend] = process.argv.slice(2);
if (!destination || !backend) throw new Error('Usage: node tools/create.mjs <new directory> <iknow-back>');
const front = fileURLToPath(new URL('../', import.meta.url));
const target = resolve(destination);
const name = basename(target);
if (!/^[\p{L}\p{N}][\p{L}\p{N} ._-]*$/u.test(name)) throw new Error('Invalid project name');
function snapshot(root, paths) {
  const git = (...args) => execFileSync('git', ['-C', root, ...args], { maxBuffer: 32 * 1024 * 1024 });
  const tree = git('write-tree').toString().trim();
  const archive = git('archive', '--format=tar', tree, '--', ...paths);
  const commit = git('rev-parse', '--verify', 'HEAD').toString().trim();
  const clean = tree === git('rev-parse', 'HEAD^{tree}').toString().trim();
  const tags = clean ? git('tag', '--points-at', commit).toString().trim().split(/\r?\n/) : [];
  return { tree, archive, commit, tags, clean };
}
const ui = snapshot(front, [
  'LICENSE',
  'NOTICE',
  'package.json',
  'pnpm-lock.yaml',
  'pnpm-workspace.yaml',
  '.gitignore',
  '.oxlintrc.json',
  '.oxfmtrc.json',
  '.editorconfig',
  'playwright.approvals.config.mjs',
  '.nvmrc',
  'playwright.config.mjs',
  'apps',
  'packages',
  'tests',
  'contracts',
  'tools/agent-guard.mjs',
  'tools/contract.mjs',
  'tools/create.mjs',
  'tools/licenses.mjs',
  'tools/boundaries.mjs',
  'tools/size.mjs',
  'tools/budget.mjs',
  'tools/package-api.mjs',
  'CHANGELOG.md',
  'docs/usage.md',
  'docs/development.md',
  'docs/ui-kit.md',
  'docs/operations.md',
  'docs/security.md',
  'docs/release-checklist.md',
  '.claude/skills/ui-copy/SKILL.md',
  'docs/library.md',
  'docs/upgrading.md',
  'docs/upgrading',
  '.dependency-cruiser.cjs'
]);
const api = snapshot(resolve(backend), [
  'LICENSE',
  'NOTICE',
  'tools/central.py',
  'tools/test_license.py',
  'spring',
  'ops',
  'docs/spring.md',
  'docs/spring-modules.md',
  'docs/workflows.md',
  'docs/security.md',
  'docs/migrations.md',
  'docs/upgrading',
  '.gitignore'
]);
mkdirSync(target);
for (const [dir, data] of [
  ['frontend', ui],
  ['backend', api]
]) {
  const cwd = resolve(target, dir);
  mkdirSync(cwd);
  execFileSync('tar', ['-xf', '-'], { cwd, input: data.archive });
}
writeFileSync(
  resolve(target, 'verify.sh'),
  `#!/bin/sh
set -eu
cd -P "$(dirname "$0")"
root=$PWD
cd backend
./spring/gradlew --no-daemon -p spring check publishAllPublicationsToCandidateRepository
./spring/test-candidate.sh
./spring/gradlew --no-daemon -p spring/example "-PiknowRepository=$PWD/spring/build/repository" -Pstorage=mybatis -PwithActuator=true :core:application:bootJar
jar="$PWD/spring/example/core/application/build/libs/application.jar"
cd "$root/frontend"
pnpm install --frozen-lockfile
pnpm check
pnpm exec playwright install chromium firefox webkit
pnpm test:e2e
TEST_WORKFLOWS=1 TEST_WORKFLOW_LOAD=1 SPRING_BOOT_JAR="$jar" pnpm test:spring
`,
  { mode: 0o755 }
);
function source(label, data) {
  return (
    '- ' +
    label +
    ' 기준 커밋 ' +
    data.commit +
    ', 트리 ' +
    data.tree +
    (data.clean ? '' : ' (스테이징된 변경 포함)') +
    '\n'
  );
}

function packageVersion(key) {
  const pkg = JSON.parse(readFileSync(resolve(target, 'frontend/packages', key, 'package.json'), 'utf8'));
  const tag = ui.tags.find((value) => value === key + '-v' + pkg.version || value === pkg.name + '@' + pkg.version);
  return '- ' + pkg.name + '@' + pkg.version + ' · 원본 릴리스 태그 ' + (tag ?? '확인되지 않음') + '\n';
}

writeFileSync(
  resolve(target, 'README.md'),
  '# ' +
    name +
    '\n\nJDK 17, Node 24, pnpm 10.32.1, Git과 tar를 준비한 뒤 ./verify.sh를 실행합니다. Linux에서는 Playwright용 시스템 라이브러리도 필요합니다.\n\n' +
    source('프런트엔드', ui) +
    source('백엔드', api) +
    packageVersion('core') +
    packageVersion('ui') +
    '\n[원본 수정 및 보안 패치 적용](frontend/docs/upgrading.md)\n'
);
