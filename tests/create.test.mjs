import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';

test('generated project includes Spring documentation and browser verification', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'iknow-create-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const target = join(root, 'sample project');
  const frontDocs = [
    'LICENSE',
    'NOTICE',
    'docs/development.md',
    'docs/ui-kit.md',
    'docs/operations.md',
    'docs/security.md',
    'docs/release-checklist.md',
    '.claude/skills/ui-copy/SKILL.md'
  ];
  const backDocs = [
    'LICENSE',
    'NOTICE',
    'tools/central.py',
    'tools/test_license.py',
    'docs/spring.md',
    'docs/spring-modules.md',
    'docs/workflows.md',
    'docs/upgrading/1.2.0.md',
    'docs/security.md',
    'docs/migrations.md'
  ];
  for (const file of [
    ...frontDocs,
    ...backDocs,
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
    'apps/a',
    'packages/a',
    'tests/a',
    'contracts/a',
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
    'docs/library.md',
    'docs/upgrading.md',
    'docs/upgrading/0000-template.md',
    '.dependency-cruiser.cjs',
    'ops/a',
    'spring/README.md'
  ]) {
    const path = join(root, file);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, file);
  }
  for (const key of ['core', 'ui']) {
    mkdirSync(join(root, 'packages', key));
    writeFileSync(join(root, 'packages', key, 'package.json'), JSON.stringify({ name: key, version: '0.3.1' }));
  }
  copyFileSync('tools/create.mjs', join(root, 'tools/create.mjs'));
  execFileSync('git', ['init', '--quiet', root]);
  execFileSync('git', ['-C', root, 'add', '-f', '.']);
  execFileSync('git', [
    '-C',
    root,
    '-c',
    'user.name=Fixture',
    '-c',
    'user.email=fixture@example.test',
    'commit',
    '-qm',
    'source'
  ]);
  writeFileSync(join(root, 'packages/core/package.json'), JSON.stringify({ name: 'core', version: '0.3.2' }));
  execFileSync('git', ['-C', root, 'add', 'packages/core/package.json']);
  execFileSync(process.execPath, [join(root, 'tools/create.mjs'), target, root]);
  for (const file of backDocs) {
    assert.equal(readFileSync(join(target, 'backend', file), 'utf8'), file);
  }
  for (const file of [...frontDocs, '.oxfmtrc.json', '.editorconfig', 'playwright.approvals.config.mjs']) {
    assert.equal(readFileSync(join(target, 'frontend', file), 'utf8'), file);
  }
  const readme = readFileSync(join(target, 'README.md'), 'utf8');
  assert.match(readme, /core@0\.3\.2 · 원본 릴리스 태그 확인되지 않음/);
  assert.match(readme, /ui@0\.3\.1/);
  assert.match(readme, /기준 커밋 [a-f0-9]{40}, 트리 [a-f0-9]{40} \(스테이징된 변경 포함\)/);
  assert.equal(readFileSync(join(target, 'frontend/docs/upgrading.md'), 'utf8'), 'docs/upgrading.md');
  const script = readFileSync(join(target, 'verify.sh'), 'utf8');
  assert.match(
    script,
    /pnpm check[\s\S]*playwright install .*chromium firefox webkit\s+pnpm test:e2e\s+TEST_WORKFLOWS/
  );
  assert.equal(readFileSync(join(target, 'frontend/tools/licenses.mjs'), 'utf8'), 'tools/licenses.mjs');
});
