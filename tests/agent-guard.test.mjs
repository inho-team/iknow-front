import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

test('commit and push guards inspect Korean paths without printing matched values', (t) => {
  const cwd = mkdtempSync(join(tmpdir(), 'guard-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  mkdirSync(join(cwd, 'tools'));
  const tool = 'tools/agent-guard.mjs';
  copyFileSync(tool, join(cwd, tool));
  const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
  git('init', '--quiet');
  git('config', 'core.quotePath', 'true');
  const base = git('write-tree');
  const file = '한글 예시.txt';
  const sample = 'AKIA' + 'X'.repeat(16);
  for (const value of [sample, 'ordinary text']) {
    writeFileSync(join(cwd, file), value);
    git('add', '--', file);
    const tree = git('write-tree');
    const input = ['refs/heads/topic', tree, 'refs/heads/topic', base].join(' ') + '\n';
    for (const mode of ['--pre-commit', '--pre-push']) {
      const result = spawnSync(process.execPath, [tool, mode], { cwd, encoding: 'utf8', input });
      assert.equal(result.status, value === sample ? 1 : 0, mode);
      assert.ok(!(result.stdout + result.stderr).includes(sample));
      if (value === sample) assert.ok(result.stderr.includes(file));
    }
  }
});
