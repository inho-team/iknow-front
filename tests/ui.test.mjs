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

test('markup stays identical to UI 0.3.0 when no new option is used', () => {
  const render = (component, props, ...children) => renderToStaticMarkup(createElement(component, props, ...children));
  const retry = () => {};
  for (const [actual, expected] of [
    [render(ui.Button, {}, '저장'), '<button type="button" class="iknow-ui-button">저장</button>'],
    [
      render(ui.Button, { type: 'submit', className: 'wide', disabled: true, 'data-size': 'x' }, '저장'),
      '<button disabled="" data-size="x" type="submit" class="iknow-ui-button wide">저장</button>'
    ],
    [
      render(ui.EmptyState, { title: '없음', description: '추가하세요', action: '추가' }),
      '<div><h2>없음</h2><p>추가하세요</p>추가</div>'
    ],
    [
      render(ui.ErrorState, { retry, contact: '문의' }, '실패'),
      '<div role="alert">실패<button type="button" class="iknow-ui-button">다시 시도</button><p>문의</p></div>'
    ],
    [render(ui.Banner, {}, '안내'), '<div role="status" data-tone="info">안내</div>'],
    [render(ui.Banner, { tone: 'warning' }, '주의'), '<div role="alert" data-tone="warning">주의</div>'],
    [
      render(ui.StatusIndicator, { tone: 'positive' }, '정상'),
      '<span data-tone="positive" class="iknow-ui-status">정상</span>'
    ]
  ]) {
    const sort = (html) =>
      html.replace(/<(\w+) ([^>]+)>/g, (_, tag, attrs) => tag + attrs.match(/[\w-]+="[^"]*"/g).sort());
    assert.equal(sort(actual), sort(expected));
  }
});

test('new options render names, roles and a link styled as a button', () => {
  const render = (component, props, ...children) => renderToStaticMarkup(createElement(component, props, ...children));
  const loading = render(ui.Button, { loading: true, loadingLabel: '저장 중', variant: 'weak', size: 'sm' }, '저장');
  assert.match(loading, /aria-disabled="true"[^>]*aria-busy="true"/);
  assert.doesNotMatch(loading, / disabled=""/);
  assert.match(loading, /<span aria-hidden="true">저장<\/span><span>저장 중<\/span>/);
  const link = render(
    ui.Button,
    { asChild: true, className: 'outer', block: true },
    createElement('a', { href: '/next', className: 'inner' }, '이동')
  );
  assert.match(link, /^<a [^>]*href="\/next"[^>]*>이동<\/a>$/);
  assert.match(link, /data-variant="primary"/);
  assert.match(link, /class="iknow-ui-button outer inner"/);
  assert.doesNotMatch(link, /type=/);
  assert.match(render(ui.Badge, { tone: 'warning' }, '확인 필요'), /data-tone="warning" class="iknow-ui-badge"/);
  const error = render(ui.ErrorState, {
    title: '실패',
    titleAs: 'p',
    variant: 'card',
    retry() {},
    retryLabel: '다시 확인'
  });
  assert.match(error, /role="alert"[^>]*data-variant="card"><p>실패<\/p>.*다시 확인/);
  assert.match(render(ui.Banner, { tone: 'critical', title: '중단' }), /role="alert"[^>]*class="iknow-ui-banner"/);
});

test('UI 0.6.0 options reach the rendered elements', () => {
  const render = (component, props, ...children) => renderToStaticMarkup(createElement(component, props, ...children));
  const bare = render(ui.Button, { bare: true, size: 'icon', variant: 'neutral', 'aria-label': '검색' });
  assert.match(bare, /data-size="icon"[^>]*data-bare=""/);
  assert.match(render(ui.Button, { size: 'xl' }, '시작'), /data-size="xl"/);
  const banner = render(ui.Banner, { title: '점검 안내', titleId: 'notice', className: 'wide' }, '오늘 밤');
  assert.match(banner, /class="iknow-ui-banner wide"/);
  assert.match(banner, /<p id="notice" class="iknow-ui-banner-title">점검 안내<\/p>/);
  assert.match(render(ui.Banner, { className: 'wide' }, '안내'), /^<div role="status" data-tone="info" class="wide">/);
  for (const component of [ui.EmptyState, ui.ErrorState]) {
    assert.match(render(component, { title: '없음', className: 'wide' }), /^<div[^>]* class="wide">/);
    assert.match(
      render(component, { title: '없음', className: 'wide', variant: 'card' }),
      /^<div[^>]* class="iknow-ui-state wide" data-variant="card">/
    );
  }
});
