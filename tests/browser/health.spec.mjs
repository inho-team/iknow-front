import { createServer } from 'node:http';
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { listen, startExampleServer } from '../support/example-server.mjs';

const originalOrigin = process.env.API_ORIGIN;
const originalMode = process.env.API_HEALTH_MODE;
const upstreamRequests = [];
let upstream;
let app;
let upstreamStatus;
let gate;

function respond(status) {
  upstreamStatus = status;
  gate?.resolve();
  gate = undefined;
}

test.beforeAll(async () => {
  upstream = await listen(
    createServer(async (request, response) => {
      upstreamRequests.push(request.url);
      if (request.url !== '/ready') {
        response.writeHead(404).end();
        return;
      }
      await gate?.promise;
      response.writeHead(upstreamStatus, { 'Content-Type': 'application/json' });
      response.end(JSON.stringify({ status: upstreamStatus === 200 ? 'ok' : 'unavailable' }));
    })
  );
  process.env.API_ORIGIN = upstream.origin;
  process.env.API_HEALTH_MODE = 'readiness';
  app = await startExampleServer();
});

test.beforeEach(() => {
  upstreamRequests.length = 0;
  upstreamStatus = 200;
});

test.afterEach(() => respond(200));

test.afterAll(async () => {
  try {
    await app?.close();
  } finally {
    if (originalOrigin === undefined) delete process.env.API_ORIGIN;
    else process.env.API_ORIGIN = originalOrigin;
    if (originalMode === undefined) delete process.env.API_HEALTH_MODE;
    else process.env.API_HEALTH_MODE = originalMode;
    await upstream?.close();
  }
});

test('shows the initial pending state while the backend response is held', async ({ page }) => {
  // Observe streamed markup in the browser without holding the upstream during Playwright assertions.
  await page.addInitScript(() => {
    const observer = new MutationObserver(() => {
      const heading = document.querySelector('h1');
      const status = document.querySelector('[role=status]');
      const button = document.querySelector('button');
      if (
        heading?.textContent === '서비스 상태' &&
        heading.getClientRects().length &&
        status?.textContent.includes('API의 응답을 기다리고 있습니다.') &&
        button?.disabled &&
        button.textContent === '다시 확인'
      ) {
        window.sawPendingHealth = true;
        observer.disconnect();
      }
    });
    observer.observe(document, { childList: true, subtree: true });
  });
  gate = Promise.withResolvers();
  await page.goto(app.origin, { waitUntil: 'commit' });
  respond(200);
  await page.waitForFunction(() => window.sawPendingHealth === true);
  await expect(page.getByRole('status')).toContainText('API 상태가 정상입니다.');
  await expect(page.getByRole('button', { name: '다시 확인' })).toBeEnabled();
  expect(upstreamRequests).toEqual(['/ready']);
});

test('keyboard recheck blocks duplicate requests and keeps focus through failure and recovery', async ({
  page,
  browserName
}) => {
  const healthUrl = new URL('/api/v1/health', app.origin).href;
  const refreshes = [];
  page.on('request', (request) => {
    if (request.url() === healthUrl) refreshes.push(request.method());
  });

  await page.goto(app.origin);
  const status = page.getByRole('status');
  const refresh = page.getByRole('button', { name: '다시 확인' });
  await expect(status).toContainText('API 상태가 정상입니다.');
  await page.keyboard.press(browserName === 'webkit' && process.platform === 'darwin' ? 'Alt+Tab' : 'Tab');
  await expect(refresh).toBeFocused();

  gate = Promise.withResolvers();
  await page.keyboard.press('Enter');
  await expect(status).toContainText('API의 응답을 기다리고 있습니다.');
  await expect(refresh).toBeDisabled();
  await expect(refresh).toBeFocused();
  await page.keyboard.press('Enter');
  const failedResponse = page.waitForResponse(healthUrl);
  respond(503);
  expect((await failedResponse).status()).toBe(503);
  await expect(status).toContainText('API의 정상 상태를 확인할 수 없습니다.');
  await expect(refresh).toBeFocused();
  expect(refreshes).toEqual(['GET']);
  await checkAccessibility(page);

  respond(200);
  const [recoveredResponse] = await Promise.all([page.waitForResponse(healthUrl), page.keyboard.press('Enter')]);
  expect(recoveredResponse.status()).toBe(200);
  await expect(status).toContainText('API 상태가 정상입니다.');
  await expect(refresh).toBeFocused();
  expect(refreshes).toEqual(['GET', 'GET']);
  await checkAccessibility(page);
  expect(upstreamRequests).toEqual(['/ready', '/ready', '/ready']);
});

test('pending refresh has no axe violations', async ({ page }) => {
  // Freeze just this request so the accessibility scan does not race the network deadline.
  await page.addInitScript(() => {
    const original = window.fetch;
    window.fetch = (input, options) => (input === '/api/v1/health' ? new Promise(() => {}) : original(input, options));
  });
  await page.goto(app.origin);
  await page.getByRole('button', { name: '다시 확인' }).click();
  await expect(page.getByRole('status')).toContainText('API의 응답을 기다리고 있습니다.');
  await checkAccessibility(page);
});

test('fits the viewport and has no axe violations in the normal state', async ({ page }) => {
  await page.goto(app.origin);
  await expect(page.getByRole('status')).toContainText('API 상태가 정상입니다.');
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth
  );
  expect(overflow).toBeLessThanOrEqual(0);

  await checkAccessibility(page);
});

async function checkAccessibility(page) {
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.map(({ id, nodes }) => ({ id, targets: nodes.map((node) => node.target) }))).toEqual([]);
}

test('missing page has no axe violations', async ({ page }) => {
  const response = await page.goto(app.origin + '/missing-page');
  expect(response.status()).toBe(404);
  await checkAccessibility(page);
});

for (const mode of ['offline', 'timeout']) {
  test('keyboard recovery after ' + mode, async ({ page, context }) => {
    await page.goto(app.origin);
    const button = page.getByRole('button', { name: '다시 확인' });
    const status = page.getByRole('status');
    await expect(status).toContainText('API 상태가 정상입니다.');
    if (mode === 'offline') await context.setOffline(true);
    else await page.route('**/api/v1/health', () => {});
    await button.press('Enter');
    await expect(status).toContainText(
      mode === 'offline' ? '네트워크 연결을 확인해 주세요.' : '응답 시간이 초과됐습니다.',
      { timeout: 12000 }
    );
    await expect(button).toBeFocused();
    await context.setOffline(false);
    await page.unroute('**/api/v1/health');
    await button.press('Enter');
    await expect(status).toContainText('API 상태가 정상입니다.');
    await expect(button).toBeFocused();
    await checkAccessibility(page);
  });
}
