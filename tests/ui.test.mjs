import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';
import * as ui from '../packages/ui/dist/index.js';

const require = createRequire(new URL('../apps/example/package.json', import.meta.url));
const { createElement } = require('react');
const { renderToStaticMarkup } = require('react-dom/server');

test('TextField connects the label, hint and error to the native input', () => {
  assert.equal(typeof ui.TextField, 'function');
  const html = renderToStaticMarkup(
    createElement(ui.TextField, {
      id: 'email',
      name: 'email',
      type: 'email',
      label: '이메일',
      hint: '업무용 주소를 입력하세요.',
      error: '이메일 주소를 확인하세요.',
      'aria-describedby': 'contact-policy',
      required: true
    })
  );
  const input = html.match(/<input\b[^>]*>/)?.[0] ?? '';
  assert.match(html, /<label[^>]* for="email"[^>]*>이메일<\/label>/);
  assert.match(html, /<p[^>]* id="email-hint"[^>]*>업무용 주소를 입력하세요\./);
  assert.match(html, /<p[^>]* id="email-error"[^>]*>이메일 주소를 확인하세요\./);
  assert.match(input, /id="email"/);
  assert.match(input, /name="email"/);
  assert.match(input, /type="email"/);
  assert.match(input, /\brequired=""/);
  assert.match(input, /aria-invalid="true"/);
  assert.match(input, /aria-describedby="contact-policy email-hint email-error"/);
});

test('TextField omits absent descriptions and leaves native input state available', () => {
  assert.equal(typeof ui.TextField, 'function');
  const html = renderToStaticMarkup(
    createElement(ui.TextField, {
      id: 'service-name',
      label: '서비스 이름',
      defaultValue: 'iKnow',
      disabled: true
    })
  );
  const input = html.match(/<input\b[^>]*>/)?.[0] ?? '';
  assert.match(input, /type="text"/);
  assert.match(input, /\bdisabled=""/);
  assert.match(input, /value="iKnow"/);
  assert.doesNotMatch(input, /aria-(?:invalid|describedby)=/);
});

test('state components expose headings, alerts and actions', () => {
  const render = (component, props) => renderToStaticMarkup(createElement(component, props));
  assert.match(render(ui.EmptyState, { title: 'Empty', description: 'Start' }), /<h2>Empty/);
  assert.match(render(ui.ErrorState, { children: 'Error', retry() {} }), /role="alert".*button/);
  assert.match(render(ui.Banner, { children: 'Info' }), /role="status"/);
  assert.match(render(ui.Banner, { tone: 'warning', children: 'Stop' }), /role="alert"/);
});
