import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { test } from 'node:test';

// Windows의 npm은 .cmd 파일이라 셸을 거쳐야 실행됩니다.
const shell = process.platform === 'win32';

test('an offline consumer can install and call all published core exports', () => {
  const cwd = mkdtempSync(join(tmpdir(), 'iknow-package-'));
  try {
    // Pack the exact dependency installed from pnpm-lock.yaml, even with an empty npm cache.
    const env = { ...process.env, npm_config_cache: join(cwd, 'empty-cache') };
    // Copy out of pnpm's hard-linked store so tar includes identical files under each path.
    const source = join(cwd, 'zod');
    const installed = realpathSync('packages/core/node_modules/zod');
    mkdirSync(source);
    for (const file of readdirSync(installed, { recursive: true, withFileTypes: true })) {
      const path = join(file.parentPath, file.name);
      const target = join(source, relative(installed, path));
      if (file.isDirectory()) mkdirSync(target, { recursive: true });
      if (file.isFile()) copyFileSync(path, target);
    }
    const [pack, ui, zod] = JSON.parse(
      execFileSync(
        'npm',
        [
          'pack',
          './packages/core',
          './packages/ui',
          shell ? `"${source}"` : source,
          '--offline',
          '--ignore-scripts',
          '--json',
          '--pack-destination',
          shell ? `"${cwd}"` : cwd
        ],
        { encoding: 'utf8', shell, env }
      )
    );
    for (const archive of [pack, ui]) {
      for (const file of ['LICENSE', 'NOTICE']) {
        const content = execFileSync('tar', ['-xOf', archive.filename, 'package/' + file], { cwd });
        assert.deepEqual(content, readFileSync(file));
      }
      const json = execFileSync('tar', ['-xOf', archive.filename, 'package/package.json'], { cwd, encoding: 'utf8' });
      assert.equal(JSON.parse(json).license, 'Apache-2.0');
    }
    writeFileSync(join(cwd, 'package.json'), '{"private":true,"type":"module"}');
    execFileSync(
      'npm',
      [
        'install',
        '--ignore-scripts',
        '--offline',
        '--no-audit',
        '--no-fund',
        './' + zod.filename,
        './' + pack.filename
      ],
      { cwd, shell, env }
    );
    const manifest = JSON.parse(readFileSync(join(cwd, 'node_modules/@inho-team/iknow-front/package.json'), 'utf8'));
    assert.equal(manifest.dependencies.zod, zod.version);
    writeFileSync(
      join(cwd, 'consumer.mjs'),
      `
      import assert from 'node:assert/strict';
      import { readReadiness } from '@inho-team/iknow-front';
      import { createBffFetch, readBffError, readBffJson } from '@inho-team/iknow-front/browser';
      import { parseNoteId } from '@inho-team/iknow-front/ids';
      import { HealthSchema } from '@inho-team/iknow-front/contracts';
      import { standardWebHeaders } from '@inho-team/iknow-front/headers';
      const request = async () => Response.json({ status: 'ok' });
      assert.equal(await readReadiness(new URL('https://example.test'), request), 'ok');
      assert.equal(await readBffJson('/api/v1/test', x => x.status, request), 'ok');
      const response = await createBffFetch({ fetch: request })('/api/v1/test');
      assert.equal((await readBffError(response)).code, 'BFF_HTTP');
      assert.ok(parseNoteId("1").ok);
      assert.deepEqual(HealthSchema.parse({ online: true }), { online: true });
      assert.ok(standardWebHeaders().some(h => h.key === 'X-Content-Type-Options'));
    `
    );
    execFileSync(process.execPath, ['consumer.mjs'], { cwd, stdio: 'inherit' });
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});
