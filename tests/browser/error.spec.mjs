import { execFileSync } from 'node:child_process';
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { startExampleServer } from '../support/example-server.mjs';

let app;
test.beforeAll(async () => {
  app = await startExampleServer();
  process.env.WORKFLOW_WEB_ORIGIN = app.origin;
});
test.afterAll(async () => {
  delete process.env.WORKFLOW_WEB_ORIGIN;
  await app?.close();
});

async function accessible(page) {
  expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id)).toEqual([]);
}

test('the route boundary focuses its heading, logs only a digest and retries rendering', async ({ page, context }) => {
  const errors = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await context.addCookies([{ url: app.origin, name: 'marker', value: 'private-cookie' }]);
  const team = { id: crypto.randomUUID(), name: 'private-body', role: 'viewer' };
  await page.route('**/api/v1/organizations', (route) =>
    route.fulfill({ json: [{ ...team, extra: 'private-response' }] })
  );
  // Inject a render failure only when Account maps the decoded organization list.
  await page.addInitScript(() => {
    const map = Array.prototype.map;
    Array.prototype.map = function (...args) {
      if (this.length === 1 && this[0]?.name === 'private-body') {
        const error = new Error('Render failed');
        error.digest = '73921';
        error.body = this[0];
        error.cookie = document.cookie;
        error.response = 'private-response';
        throw error;
      }
      return map.apply(this, args);
    };
    window.restoreRender = () => {
      Array.prototype.map = map;
    };
  });
  await page.goto(app.origin + '/account');
  const heading = page.getByRole('heading', { name: '화면을 표시하지 못했습니다' });
  await expect(heading).toBeVisible();
  await expect(heading).toBeFocused();
  expect(errors.filter((line) => line.includes('[ROUTE_ERROR]'))).toEqual([
    '[ROUTE_ERROR] The page failed to render. digest=73921'
  ]);
  for (const secret of ['private-cookie', 'private-body', 'private-response', team.id]) {
    expect(errors.join(' ')).not.toContain(secret);
  }
  await accessible(page);
  await page.evaluate(() => window.restoreRender());
  await page.getByRole('button', { name: '다시 시도' }).press('Enter');
  await expect(page.getByRole('heading', { name: team.name })).toBeVisible();
  // The retried route can commit its content before Next restores the page metadata.
  await expect(page).toHaveTitle('계정과 조직 | iKnow');
  await accessible(page);
});

for (const mode of ['offline', '503']) {
  test('account can retry its initial lookup after ' + mode, async ({ page, context }) => {
    if (mode === 'offline') {
      await page.exposeFunction('disconnect', () => context.setOffline(true));
      await page.addInitScript(() => {
        const request = window.fetch;
        let first = true;
        window.fetch = async (...args) => {
          if (first && args[0] === '/api/v1/organizations') {
            first = false;
            await window.disconnect();
          }
          return request(...args);
        };
      });
    } else await page.route('**/api/v1/organizations', (route) => route.fulfill({ status: 503 }));
    await page.goto(app.origin + '/account');
    await expect(page.getByRole('main').getByRole('alert')).toContainText(
      mode === 'offline' ? '네트워크 연결' : '조직 목록을 확인할 수 없습니다'
    );
    const retry = page.getByRole('button', { name: '다시 시도' });
    await expect(retry).toBeVisible();
    await context.setOffline(false);
    await accessible(page);
    await page.route('**/api/v1/organizations', (route) => route.fulfill({ json: [] }));
    await retry.press('Enter');
    await expect(page.getByRole('heading', { name: '내 조직' })).toBeVisible();
    await expect(page.getByRole('main').getByRole('alert')).toHaveCount(0);
    await accessible(page);
  });
}

test('the global boundary renders its own document before hydration', async ({ page }) => {
  const html = execFileSync(process.execPath, ['tests/support/global-error.mjs'], { encoding: 'utf8' });
  await page.setContent(html);
  await expect(page.locator('html')).toHaveAttribute('lang', 'ko');
  await expect(page.getByRole('heading', { name: '서비스를 표시하지 못했습니다' })).toBeVisible();
  await expect(page.getByRole('button', { name: '다시 시도' })).toBeVisible();
  expect(html).not.toContain('private');
});
