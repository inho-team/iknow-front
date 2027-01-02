import { buildSync } from 'esbuild';
import { gzipSync } from 'node:zlib';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';

test('UI style tokens and isolated subpath budgets', () => {
  const css = readFileSync('packages/ui/components.css', 'utf8');
  assert.doesNotMatch(css, /#[0-9a-f]{3,8}\b|\dpx\b/i);
  for (const [key, budget] of Object.entries({
    layout: 400,
    table: 1830,
    tabs: 700,
    toast: 1220,
    dialog: 1350,
    select: 360,
    skeleton: 390
  })) {
    const result = buildSync({
      entryPoints: ['packages/ui/dist/' + key + '.js'],
      minify: true,
      bundle: true,
      write: false,
      external: ['react']
    });
    const bytes = gzipSync(result.outputFiles[0].contents).length;
    console.log(key, bytes);
    assert.ok(bytes <= budget, key + ' exceeds ' + budget);
  }
});

import { createRequire } from 'node:module';
import { Select } from '../packages/ui/dist/select.js';
import { Skeleton } from '../packages/ui/dist/skeleton.js';
import { Toast } from '../packages/ui/dist/toast.js';
const require = createRequire(new URL('../apps/example/package.json', import.meta.url));
const { renderToStaticMarkup } = require('react-dom/server');
const { createElement } = require('react');
test('labels, busy state and bounded announcements survive static rendering', () => {
  const select = renderToStaticMarkup(createElement(Select, { label: '팀', id: 'team' }));
  assert.match(select, /<label for="team">팀<select[^>]+id="team"/);
  const loading = renderToStaticMarkup(createElement(Skeleton));
  assert.match(loading, /aria-busy="true"/);
  assert.match(loading, /aria-hidden="true"/);
  const toast = renderToStaticMarkup(
    createElement(Toast, {
      items: ['one', 'two', 'three', 'four'].map((id) => ({ id, message: id, tone: id === 'four' ? 'error' : 'info' })),
      onDismiss() {}
    })
  );
  assert.doesNotMatch(toast, /one/);
  assert.match(toast, /role="alert">four/);
  assert.match(toast, /role="status">two/);
});
