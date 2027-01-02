import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
import { gzipSync } from 'node:zlib';
import { enforce } from './budget.mjs';

const build = 'apps/example/.next';
const { rootMainFiles } = JSON.parse(readFileSync(join(build, 'build-manifest.json')));
assert.ok(rootMainFiles.length);
const chunks = new Map();
for (const file of readdirSync(join(build, 'static/chunks'), { recursive: true })) {
  const key = 'static/chunks/' + file.replaceAll('\\', '/');
  if (/\.(?:js|css)$/.test(key)) chunks.set(key, gzipSync(readFileSync(join(build, key))).length);
}
const metrics = {};
for (const [route, prefix] of [
  ['/', ''],
  ['/account', 'account/'],
  ['404', '_not-found/']
]) {
  const context = {};
  const manifest = join(build, 'server/app', prefix + 'page_client-reference-manifest.js');
  runInNewContext(readFileSync(manifest, 'utf8'), context, { timeout: 1000 });
  const { entryJSFiles } = context.__RSC_MANIFEST['/' + prefix + 'page'];
  const entries = Object.values(entryJSFiles).flat();
  assert.ok(entries.length, 'Missing client entries for ' + route);
  const files = new Set([...rootMainFiles, ...entries]);
  metrics[route] = [...files].reduce((total, path) => {
    assert.ok(chunks.has(path), 'Missing JS chunk ' + path);
    return total + chunks.get(path);
  }, 0);
}
metrics.total = [...chunks.values()].reduce((a, b) => a + b, 0);
metrics.largest = Math.max(...chunks.values());
for (const name of ['core', 'ui']) {
  const [pack] = JSON.parse(
    execFileSync('npm', ['pack', './packages/' + name, '--dry-run', '--json', '--ignore-scripts', '--offline'], {
      shell: process.platform === 'win32',
      encoding: 'utf8'
    })
  );
  metrics[name] = pack.size;
}
console.log('Bundle gzip bytes', JSON.stringify(metrics));
enforce(metrics, {
  '/': 194000,
  '/account': 196000,
  404: 156000,
  total: 249000,
  largest: 82000,
  // Allow 4.5 kB for the compressed Apache license and attribution in each tarball.
  core: 13600,
  ui: 31500
});
