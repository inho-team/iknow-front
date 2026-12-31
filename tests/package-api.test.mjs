import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';

test('PR comparison rejects removed exports and signature edits even with a replaced snapshot', (t) => {
  const cwd = mkdtempSync(join(tmpdir(), 'iknow-public-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const write = (file, value) => writeFileSync(join(cwd, file), value);
  const tool = resolve('tools/package-api.mjs');
  const run = (...args) =>
    execFileSync(process.execPath, [tool, ...args], {
      cwd,
      encoding: 'utf8',
      stdio: 'pipe',
      env: { ...process.env, PACKAGE_API_BASE: '' }
    });
  const manifest = (version) =>
    write(
      'packages/core/package.json',
      JSON.stringify({
        name: 'core',
        version,
        exports: { '.': { types: './dist/index.d.ts', import: './dist/index.js' } }
      })
    );
  for (const folder of ['packages/core/dist', 'packages/ui/dist', 'contracts', 'docs/upgrading']) {
    mkdirSync(join(cwd, folder), { recursive: true });
  }
  write(
    'packages/ui/package.json',
    JSON.stringify({
      name: 'ui',
      version: '0.2.0',
      exports: { './styles.css': './styles.css' }
    })
  );
  write('packages/ui/styles.css', ':root { --iknow-ink: black; }');
  manifest('0.5.0');
  const file = 'packages/core/dist/index.d.ts';
  write(file, 'export declare function read(id: string): string; export type Removed = number;');
  const docs = (version, note = '') => {
    const versions = 'core ' + version + ' 후보, UI 0.2.0 후보\n';
    for (const path of ['docs/usage.md', 'docs/library.md', 'CHANGELOG.md']) write(path, versions + note);
  };
  docs('0.5.0');
  run('--write');
  write('packages/ui/styles.css', ':root { --iknow-muted: black; }');
  assert.throws(() => run(), /removed ui .+styles.css:--iknow-ink/);
  write('packages/ui/styles.css', ':root { --iknow-ink: black; }');
  const base = join(cwd, 'contracts/package-api.json');
  const previous = join(cwd, 'pr.json');
  copyFileSync(base, previous);
  write(file, 'export declare function read(id: string, token: string): string;');
  const denied = (error) => /changed core \.:read/.test(error.stderr) && /removed core \.:Removed/.test(error.stderr);
  assert.throws(() => run(), denied);
  manifest('0.6.0');
  const note = 'BREAKING core 0.6.0 .:read\nBREAKING core 0.6.0 .:Removed';
  docs('0.6.0', note);
  write('docs/upgrading/0.6.0.md', 'BREAKING core 0.6.0 .:read');
  assert.throws(() => run('--write'), /removed core \.:Removed/);
  write('docs/upgrading/0.6.0.md', note);
  run('--write');
  const compare = () =>
    execFileSync(process.execPath, [tool], {
      cwd,
      stdio: 'pipe',
      encoding: 'utf8',
      env: { ...process.env, PACKAGE_API_BASE: previous }
    });
  compare();
  docs('0.6.0');
  assert.throws(compare, denied);
  manifest('0.4.0');
  docs('0.4.0');
  assert.throws(compare, /version regression/);
});
