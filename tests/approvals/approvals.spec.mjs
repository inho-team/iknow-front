import { createServer } from 'node:http';
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { listen, startExampleServer } from '../support/example-server.mjs';
let app, up, role, rows, keys, tags, failures;
const id = crypto.randomUUID();
function row(n) {
  return {
    id: n ? crypto.randomUUID() : id,
    title: '노트북 ' + n,
    category: '장비',
    currency: 'KRW',
    amountMinor: 1000,
    createdBy: 'user',
    createdAt: '2026-01-01T00:00:00Z',
    evidence: '',
    version: 1,
    status: 'DRAFT'
  };
}
async function mock(req, res) {
  const url = new URL(req.url, up.origin);
  const path = url.pathname;
  function send(status, data) {
    res.writeHead(status, {
      'content-type': 'application/json',
      etag: '"' + rows[0].version + '"',
      'Retry-After': '3'
    });
    res.end(JSON.stringify(data));
  }
  if (req.headers.authorization !== 'Bearer ' + 'a'.repeat(40)) return send(401, { code: 'AUTH' });
  if (req.headers['x-organization-id'] !== 'team') return send(404, { code: 'UNKNOWN' });
  if (path.endsWith('/approval-members')) {
    if (role !== 'ADMIN') return send(403, { code: 'DENIED' });
    return send(
      200,
      url.searchParams.has('cursor')
        ? { items: [{ actor: 'second', role: 'AUDITOR' }], nextCursor: null }
        : { items: [{ actor: 'first', role: 'ADMIN' }], nextCursor: 'first' }
    );
  }
  if (path.endsWith('/result')) {
    res.writeHead(200, { 'content-type': 'text/csv' });
    res.write('id,');
    res.end('amount');
    return;
  }
  if (path.includes('settlement-reports')) return send(200, { id, status: 'done' });
  if (path.endsWith('/audit') || path.endsWith('/audit-events'))
    return send(200, {
      items: [{ action: url.searchParams.has('cursor') ? 'CREATE' : 'PAID', actor: 'admin', comment: null }],
      nextCursor: url.searchParams.has('cursor') ? null : 'history'
    });
  if (req.method === 'GET') {
    if (path.endsWith('approval-requests')) {
      const offset = url.searchParams.has('cursor') ? 20 : 0;
      return send(200, { role, items: rows.slice(offset, offset + 20), nextCursor: offset ? null : 'more' });
    }
    return send(200, { ...rows[0], role, allowedTransitions: [] });
  }
  if (role === 'AUDITOR') return send(403, { code: 'DENIED' });
  let raw = '';
  for await (const chunk of req) raw += chunk;
  const data = JSON.parse(raw);
  if (path.endsWith('approval-requests')) {
    keys.push(req.headers['idempotency-key']);
    if (failures.length) return send(failures.shift(), { code: 'RETRY' });
    Object.assign(rows[0], data);
    return send(201, { id });
  }
  if (failures[0] === 'timeout') {
    failures.shift();
    return;
  }
  if (failures.length) return send(failures.shift(), { code: 'DENIED' });
  tags.push(req.headers['if-match']);
  if (tags.at(-1) !== '"' + rows[0].version + '"') return send(412, { code: 'STALE' });
  if (path.endsWith('transitions')) rows[0].status = data.to;
  else Object.assign(rows[0], data);
  rows[0].version++;
  send(200, { ...rows[0], role, allowedTransitions: [] });
}
test.beforeAll(async () => {
  up = await listen(createServer(mock));
  process.env.API_ORIGIN = up.origin;
  process.env.EXAMPLE_APPROVALS = '1';
  app = await startExampleServer();
  process.env.WORKFLOW_WEB_ORIGIN = app.origin;
});
test.afterAll(async () => {
  await app?.close();
  await up?.close();
});
test.beforeEach(async ({ page }) => {
  role = 'REQUESTER';
  rows = Array.from({ length: 25 }, (_, i) => row(i));
  keys = [];
  tags = [];
  failures = [];
  await session(page);
});
async function session(page) {
  await page.route(/\/(?:examples|api\/v1)\/approvals/, async (route) => {
    const response = await route.fetch({
      headers: { ...route.request().headers(), Origin: app.origin, Cookie: '__Host-iknow=' + 'a'.repeat(40) }
    });
    await route.fulfill({ response });
  });
}
async function check(page) {
  const result = await new AxeBuilder({ page }).analyze();
  expect(result.violations.map((v) => [v.id, v.nodes.map((n) => n.target)])).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
}
function go(page, path = '', org = 'team') {
  return page.goto(app.origin + '/examples/approvals' + path + '?org=' + org);
}
function button(page, name) {
  return page.getByRole('button', { name, exact: true });
}
async function transition(page, name) {
  await button(page, name).click();
  const loaded = page.waitForEvent('load');
  await page.getByRole('dialog').getByRole('button', { name, exact: true }).click();
  await loaded;
}
async function edit(page, create) {
  await button(page, create ? '새 요청' : '초안 수정').click();
  await page.getByLabel('금액 (최소 단위)').fill('2500');
  await page.getByLabel('항목').fill('장비');
  await button(page, '다음').click();
  await page.getByLabel('제목').fill('신규 장비');
  await button(page, '다음').click();
  await button(page, '저장').click();
}
test('cursor and accessible chart', async ({ page }) => {
  await go(page);
  await page.keyboard.press('Tab');
  if (await page.locator('.iknow-skip-link').evaluate((e) => document.activeElement === e))
    await page.keyboard.press('Enter');
  await button(page, '더 보기').click();
  await expect(page).toHaveURL(/cursor=more/);
  const links = page.getByRole('link', { name: /노트북/ });
  await expect(links).toHaveCount(25);
  expect(new Set(await links.allTextContents()).size).toBe(25);
  const toggle = button(page, '표로 보기').first();
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await toggle.click();
  await expect(button(page, '표 접기')).toHaveAttribute('aria-expanded', 'true');
  await check(page);
  await page.goBack();
  await expect(links).toHaveCount(20);
  await expect(page).not.toHaveURL(/cursor/);
  await page.goForward();
  await expect(links).toHaveCount(25);
  await expect(page).toHaveURL(/cursor=more/);
});
test('retry with one key and process across roles', async ({ page }) => {
  failures = [503, 429];
  await go(page);
  await edit(page, true);
  await expect(page.getByText(/요청을 완료하지/)).toBeVisible();
  await button(page, '저장').click();
  await expect(page.getByText(/3초 후/)).toBeVisible();
  await button(page, '저장').click();
  await expect(page).toHaveURL(new RegExp(id));
  expect(keys.length).toBe(3);
  expect(keys[0]).toBeTruthy();
  expect(new Set(keys).size).toBe(1);
  await transition(page, '제출');
  await expect.poll(() => rows[0].status).toBe('SUBMITTED');
  role = 'APPROVER';
  await go(page, '/' + id);
  await page.getByLabel(/의견/).fill('확인');
  await transition(page, '승인');
  await expect.poll(() => rows[0].status).toBe('APPROVED');
  role = 'ADMIN';
  await go(page, '/' + id);
  await transition(page, '지급');
  await expect.poll(() => rows[0].status).toBe('PAID');
  role = 'AUDITOR';
  await go(page, '/' + id);
  if (page.viewportSize().width < 1024) await button(page, '감사 기록').click();
  await expect(page.getByText(/admin · PAID/)).toBeVisible();
  await check(page);
});
test('compare stale draft and save with latest tag', async ({ page }) => {
  await go(page, '/' + id);
  rows[0].version = 2;
  await edit(page, false);
  await expect(page.getByText('최신본과 비교')).toBeVisible();
  await check(page);
  await button(page, '내 입력 유지 후 다시 저장').click();
  await expect(page.getByRole('heading', { name: '신규 장비' })).toBeVisible();
  expect(tags).toEqual(['"1"', '"2"']);
});
test('tenant isolation and read only CSV', async ({ page }) => {
  role = 'AUDITOR';
  await go(page, '', 'other');
  await expect(page.getByText('요청을 찾을 수 없습니다.')).toBeVisible();
  await check(page);
  await go(page);
  await expect(button(page, '새 요청')).toHaveCount(0);
  const status = await page.evaluate(
    async (id) =>
      (
        await fetch('/api/v1/approvals/approval-requests/' + id + '/transitions?org=team', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: '{}'
        })
      ).status,
    id
  );
  expect(status).toBe(403);
  await page.getByLabel('정산 시작').fill('2026-01-01');
  await page.getByLabel('정산 종료').fill('2026-01-02');
  await button(page, '정산 요청').click();
  const csv = await page.getByText('CSV 다운로드').getAttribute('href');
  expect(await page.evaluate(async (url) => (await fetch(url)).text(), csv)).toBe('id,amount');
});
import { gzipSync } from 'node:zlib';
function observe() {
  const stats = (window.metrics = { cls: 0, lcp: 0, tasks: [] });
  for (const type of ['largest-contentful-paint', 'layout-shift', 'longtask']) {
    if (!PerformanceObserver.supportedEntryTypes.includes(type)) throw new Error('Unsupported metric ' + type);
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        if (type === 'largest-contentful-paint') stats.lcp = entry.startTime;
        if (type === 'layout-shift' && !entry.hadRecentInput) stats.cls += entry.value;
        if (type === 'longtask') stats.tasks.push([entry.startTime, entry.duration]);
      }
    }).observe({ type, buffered: true });
  }
}

async function measure(browser) {
  const context = await browser.newContext();
  try {
    const page = await context.newPage();
    await session(page);
    await page.addInitScript(observe);
    const resources = [];
    page.on('response', (response) => resources.push(response));
    await go(page);
    await expect(page.locator('.iknow-plot svg').first()).toBeVisible();
    await page.waitForLoadState('networkidle');
    await page.waitForFunction(() => window.metrics.lcp > 0);
    const metrics = await page.evaluate(() => {
      const { cls, lcp, tasks } = window.metrics;
      const fcp = performance.getEntriesByName('first-contentful-paint')[0].startTime;
      return {
        cls,
        lcp,
        tbt: tasks.reduce((n, [start, duration]) => n + Math.max(0, start + duration - Math.max(start, fcp) - 50), 0)
      };
    });
    const sizes = await Promise.all(resources.map(async (response) => gzipSync(await response.body()).length));
    return { ...metrics, bytes: sizes.reduce((n, size) => n + size, 0) };
  } finally {
    await context.close();
  }
}
test('chart performance medians', async ({ browser }) => {
  const runs = [];
  for (let i = 0; i < 3; i++) runs.push(await measure(browser));
  for (const [key, max] of Object.entries({ cls: 0.1, lcp: 2500, tbt: 200, bytes: 361000 })) {
    const value = runs.map((r) => r[key]).sort((a, b) => a - b)[1];
    console.log('approval median', key, value);
    expect(value).toBeLessThanOrEqual(max);
  }
});

test('keyboard, chart token, legend and text zoom', async ({ page }) => {
  role = 'AUDITOR';
  rows.forEach((r, i) => {
    r.status = 'PAID';
    r.amountMinor = 1000 * (i + 1);
    r.createdAt = '2026-01-' + String(i + 1).padStart(2, '0') + 'T00:00:00Z';
  });
  await go(page);
  const chart = page.locator('.iknow-figure').first();
  const path = chart.locator('.recharts-line-curve').first();
  await expect(path).toBeVisible();
  const colors = [];
  for (const theme of ['light', 'dark']) {
    await page.evaluate((v) => (document.documentElement.dataset.iknowTheme = v), theme);
    const stroke = await path.evaluate((el) => {
      const style = getComputedStyle(el);
      const sample = document.createElement('span');
      sample.style.color = style.getPropertyValue('--iknow-chart-1');
      document.body.append(sample);
      const color = getComputedStyle(sample).color;
      sample.remove();
      return [color, style.stroke];
    });
    expect(stroke[1]).toBe(stroke[0]);
    colors.push(stroke[1]);
  }
  expect(colors[0]).not.toBe(colors[1]);
  await chart.getByRole('group').press('End');
  await expect(chart.locator('[aria-live]')).toContainText('2026-01-20');
  const legend = chart.locator('[aria-pressed]').first();
  await legend.press('Space');
  await expect(legend).toHaveAttribute('aria-pressed', 'false');
  await page.evaluate(() => (document.documentElement.style.fontSize = '200%'));
  await check(page);
});

test('transition rollback, permission denial and timeout recovery', async ({ page }) => {
  failures = [403, 'timeout'];
  await go(page, '/' + id);
  for (const message of [/권한이 없습니다/, /응답 시간이 초과/]) {
    await expect(button(page, '제출')).toBeEnabled();
    await button(page, '제출').press('Enter');
    await page.getByRole('dialog').getByRole('button', { name: '제출', exact: true }).press('Enter');
    await expect(page.getByText(message)).toBeVisible({ timeout: 15000 });
    await expect(page.getByText('초안', { exact: true })).toBeVisible();
  }
  await transition(page, '제출');
  await expect(page.getByText('승인 대기', { exact: true })).toBeVisible();
});

test('administrator roster, history pagination and role separation', async ({ page }) => {
  role = 'ADMIN';
  await go(page);
  const table = page.getByRole('table', { name: '조직 구성원' });
  await expect(table.getByText('first')).toBeVisible();
  await button(page, '구성원 더 보기').press('Enter');
  await expect(table.getByText('second')).toBeVisible();
  await expect(button(page, '구성원 더 보기')).toHaveCount(0);
  if (page.viewportSize().width < 1024) await button(page, '감사 기록').press('Enter');
  await button(page, '이력 더 보기').press('Enter');
  await expect(page.getByText(/admin · CREATE/)).toBeVisible();
  await check(page);
  for (const other of ['AUDITOR', 'APPROVER', 'REQUESTER']) {
    role = other;
    await go(page);
    await expect(page.getByRole('heading', { name: '현재 목록 요약' })).toBeVisible();
    await expect(table).toHaveCount(0);
    expect(await page.evaluate(async () => (await fetch('/api/v1/approvals/approval-members?org=team')).status)).toBe(
      403
    );
  }
});
test('keyboard-only draft and high contrast dashboard', async ({ page }) => {
  await page.emulateMedia({ forcedColors: 'active', reducedMotion: 'reduce' });
  await go(page);
  await expect(page.locator('.iknow-kpis .recharts-wrapper')).toHaveCount(4);
  await check(page);
  await button(page, '새 요청').press('Enter');
  await page.getByLabel('금액 (최소 단위)').pressSequentially('150');
  await page.getByLabel('항목').pressSequentially('paper');
  await button(page, '다음').press('Enter');
  await page.getByLabel('제목').pressSequentially('keyboard');
  await button(page, '다음').press('Enter');
  await button(page, '저장').press('Enter');
  await expect(page.getByRole('heading', { name: 'keyboard' })).toBeVisible();
  await expect(button(page, '제출')).toBeEnabled();
  await keyboardTransition(page, '제출');
  await expect(page.getByText('승인 대기', { exact: true })).toBeVisible();
  role = 'APPROVER';
  await go(page, '/' + id);
  const comment = page.getByLabel(/의견/);
  await expect(comment).toBeEnabled();
  await comment.pressSequentially('reviewed');
  await keyboardTransition(page, '승인');
  role = 'ADMIN';
  await go(page, '/' + id);
  await keyboardTransition(page, '지급');
  role = 'AUDITOR';
  await go(page, '/' + id);
  if (page.viewportSize().width < 1024) await button(page, '감사 기록').press('Enter');
  await expect(page.getByText(/admin · PAID/)).toBeVisible();
  await check(page);
});

async function keyboardTransition(page, name) {
  const trigger = button(page, name);
  await expect(trigger).toBeEnabled();
  await trigger.press('Enter');
  const confirm = page.getByRole('dialog').getByRole('button', { name, exact: true });
  await expect(confirm).toBeVisible();
  const loaded = page.waitForEvent('load');
  await confirm.press('Enter');
  await loaded;
}
test('reviewer bulk partial conflict and keyboard preview', async ({ page }) => {
  role = 'APPROVER';
  rows.forEach((r) => (r.status = 'SUBMITTED'));
  await go(page);
  await expect(page.getByRole('heading', { name: '현재 목록 요약' })).toBeVisible();
  await button(page, '노트북 0 미리보기').press('Enter');
  await expect(page.getByRole('heading', { name: '노트북 0' })).toBeVisible();
  if (page.viewportSize().width < 1024) await page.keyboard.press('Escape');
  await page.getByLabel('일괄 처리 의견').pressSequentially('reviewed');
  for (const i of [0, 1]) await page.getByLabel('노트북 ' + i + ' 선택', { exact: true }).press('Space');
  failures = [412];
  await button(page, '일괄 승인').press('Enter');
  await page.getByRole('dialog').getByRole('button', { name: '일괄 승인', exact: true }).press('Enter');
  await expect(page.getByText(/노트북 0 .*412/)).toBeVisible();
  await check(page);
});
