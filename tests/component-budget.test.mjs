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
    toast: 1470,
    dialog: 2130,
    select: 670,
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

import { ConfirmDialog, Dialog } from '../packages/ui/dist/dialog.js';
import { Tabs } from '../packages/ui/dist/tabs.js';
import { TextField } from '../packages/ui/dist/index.js';
test('form and overlay markup stays identical to UI 0.3.0 when no new option is used', () => {
  const noop = () => {};
  const sort = (html) =>
    html.replace(/<(\w+) ([^>]+)>/g, (_, tag, attrs) => tag + attrs.match(/[\w-]+="[^"]*"/g).sort());
  // useId values depend on the React version, so compare their positions only.
  const clean = (html) => sort(html.replace(/_[\w]*_|«\w+»/g, '#'));
  const item = (id, label, panel) => ({ id, label, panel });
  for (const [element, expected] of [
    [
      createElement(Select, { label: '팀', id: 'team', className: 'x' }),
      '<label for="team">팀<select class="x" id="team"></select></label>'
    ],
    [
      createElement(TextField, { id: 'a', label: '이름', hint: '안내' }),
      '<div class="iknow-ui-field"><label class="iknow-ui-field-label" for="a">이름</label><input id="a" type="text" class="iknow-ui-input" aria-describedby="a-hint"/><p id="a-hint" class="iknow-ui-field-hint">안내</p></div>'
    ],
    [
      createElement(Dialog, { open: false, onClose: noop, title: '제목' }, '본문'),
      '<dialog aria-modal="true" aria-labelledby="#" class="iknow-dialog"><h2 id="#">제목</h2><button type="button" class="iknow-ui-button">닫기</button>본문</dialog>'
    ],
    [
      createElement(ConfirmDialog, {
        open: false,
        onClose: noop,
        onConfirm: noop,
        target: '장비',
        action: '삭제',
        critical: true
      }),
      '<dialog aria-modal="true" aria-labelledby="#" class="iknow-dialog"><h2 id="#">장비 삭제 확인</h2><button type="button" class="iknow-ui-button">닫기</button><p>장비 대상에 대해 삭제 작업을 진행할까요?</p><button data-critical="true" type="button" class="iknow-ui-button">삭제</button></dialog>'
    ],
    [
      createElement(Tabs, { items: [item('a', 'A', '1')], value: 'a', onChange: noop, label: '상태' }),
      '<div class="iknow-tabs"><div role="tablist" aria-label="상태"><button type="button" role="tab" id="#t0" aria-selected="true" aria-controls="#p0" tabindex="0">A</button></div><div role="tabpanel" id="#p0" aria-labelledby="#t0" tabindex="0">1</div></div>'
    ],
    [
      createElement(Toast, { items: [{ id: '1', tone: 'info', message: '저장됨' }], onDismiss: noop }),
      '<div class="iknow-stack"><div class="iknow-toast"><span role="status">저장됨</span><button aria-label="저장됨 닫기" type="button" class="iknow-ui-button">닫기</button></div></div>'
    ]
  ]) {
    assert.equal(clean(renderToStaticMarkup(element)), sort(expected));
  }
});

test('field layout wires generated ids, hints and errors', () => {
  for (const [component, tag] of [
    [Select, 'select'],
    [TextField, 'input']
  ]) {
    const html = renderToStaticMarkup(
      createElement(component, {
        label: createElement('b', null, '팀'),
        ...(component === Select && { layout: 'field' }),
        hint: '안내',
        error: '선택해 주세요.',
        'aria-describedby': 'extra'
      })
    );
    const control = html.match(new RegExp('<' + tag + '[^>]*>'))[0];
    const id = control.match(/ id="([^"]+)"/)[1];
    assert.ok(html.includes('for="' + id + '"><b>팀</b></label>'));
    assert.ok(control.includes(`aria-describedby="extra ${id}-hint ${id}-error"`));
    assert.match(control, /aria-invalid="true"/);
    assert.match(control, /class="iknow-ui-input"/);
  }
});
