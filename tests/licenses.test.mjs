import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import test from 'node:test';

function check(license, ...names) {
  const input = JSON.stringify({ [license]: names.map((name) => ({ name })) });
  return spawnSync(process.execPath, ['tools/licenses.mjs'], { input }).status;
}

test('standalone LGPL is limited to sharp libvips binaries in the @img scope', () => {
  const license = 'LGPL-3.0-or-later';
  const linux = '@img/sharp-libvips-linux-x64';
  assert.equal(check(license, linux, '@img/sharp-libvips-linux-arm64'), 0);
  assert.equal(check(license, linux, 'another-package'), 1);
  assert.equal(check(license, '@img/sharp-linux-x64'), 1);
  assert.equal(check(license, '@other/sharp-libvips-linux-x64'), 1);
  assert.equal(check('LGPL-2.1-only', linux), 1);
  assert.equal(check('Apache-2.0 AND LGPL-3.0-or-later', '@img/sharp-win32-x64'), 0);
});

test('all conjuncts must be independently permitted', () => {
  assert.equal(check('MIT AND ISC AND BSD-3-Clause', 'victory-vendor'), 0);
  assert.equal(check('MIT AND GPL-3.0', 'x'), 1);
  assert.equal(check('MIT AND LGPL-3.0-or-later', 'x'), 1);
});
