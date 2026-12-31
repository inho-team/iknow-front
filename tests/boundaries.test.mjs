import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import test from 'node:test';

test('module boundaries reject cycles, reverse imports and transitive client leaks', (t) => {
  const cwd = mkdtempSync(join(tmpdir(), 'iknow-boundaries-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  function file(name, source) {
    mkdirSync(dirname(join(cwd, name)), { recursive: true });
    writeFileSync(join(cwd, name), source);
  }
  const check = () => spawnSync(process.execPath, [resolve('tools/boundaries.mjs')], { cwd, encoding: 'utf8' });
  file('apps/example/app/error.tsx', "'use client'; import '../features/a/view';");
  file('apps/example/features/a/view.ts', "export * from '../../shared/base';");
  file('apps/example/shared/base.ts', 'export const n = 1;');
  file('packages/core/src/index.ts', 'export const n = 1;');
  file('packages/ui/src/index.ts', 'export const n = 1;');
  const clean = check();
  assert.equal(clean.status, 0, clean.stderr);
  file('apps/example/app/extra.tsx', "'use client'; export const n = 1;");
  const unapproved = check();
  assert.equal(unapproved.status, 1);
  assert.match(unapproved.stderr, /Unapproved client entry/);
  file('apps/example/app/extra.tsx', 'export const n = 1;');
  file('apps/example/features/b/server.ts', "import 'server-only';");
  file(
    'apps/example/features/a/view.ts',
    "import '../b/server'; import '../../app/error'; import '../../shared/base';"
  );
  file('apps/example/shared/base.ts', "import 'node:fs'; import 'next/headers'; import '@inho-team/iknow-front';");
  file('packages/ui/src/index.ts', "import '../../core/src/index'; import '../../../apps/example/app/error';");
  const bad = check();
  assert.equal(bad.status, 1);
  for (const rule of [
    'no-circular',
    'no-cross-feature',
    'features-may-not-import-app',
    'packages-do-not-import-apps',
    'ui-core-independent',
    'server-root',
    'client-server',
    'node:fs',
    'next/headers',
    'server-only'
  ]) {
    assert.ok(bad.stderr.includes(rule), rule + ' missing in ' + bad.stderr);
  }
});
