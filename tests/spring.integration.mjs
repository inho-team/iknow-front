import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import test from 'node:test';
import { startExampleServer } from './support/example-server.mjs';
import { startSpring } from './support/spring.mjs';
import { chromium, expect } from '@playwright/test';

async function assertJson(url, status, body) {
  const response = await fetch(url, { signal: AbortSignal.timeout(5000) });
  assert.equal(response.status, status, url);
  assert.deepEqual(await response.json(), body, url);
}

test('Next SSR and keyboard rechecks follow Spring readiness through database pool exhaustion', async (t) => {
  assert.ok(
    process.env.SPRING_BOOT_JAR,
    'Set SPRING_BOOT_JAR to the Spring example application.jar built with storage.'
  );
  const spring = await startSpring(resolve(process.env.SPRING_BOOT_JAR), t);
  process.env.API_ORIGIN = spring.origin;
  process.env.API_HEALTH_MODE = 'readiness';
  const next = await startExampleServer();
  t.after(next.close);
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 320, height: 640 } });
  const status = page.getByRole('status');
  const refresh = page.getByRole('button', { name: '다시 확인' });
  const bffUrl = next.origin + '/api/v1/health';

  assert.equal((await page.goto(next.origin)).status(), 200);
  await expect(status).toContainText('API 상태가 정상입니다.');
  await expect(refresh).toBeEnabled();
  await assertJson(spring.origin + '/health', 200, { status: 'ok' });
  await assertJson(spring.origin + '/ready', 200, { status: 'ok' });
  await assertJson(bffUrl, 200, { online: true });

  async function recheck(expectedCode, message) {
    const [response] = await Promise.all([
      page.waitForResponse((result) => result.url() === bffUrl, { timeout: 10_000 }),
      page.keyboard.press('Enter')
    ]);
    assert.equal(response.status(), expectedCode);
    await expect(status).toContainText(message);
    await expect(refresh).toBeFocused();
  }

  await spring.hold();
  await assertJson(spring.origin + '/health', 200, { status: 'ok' });
  await assertJson(spring.origin + '/ready', 503, { status: 'unavailable' });
  await page.keyboard.press('Tab');
  await expect(refresh).toBeFocused();
  await recheck(503, 'API의 정상 상태를 확인할 수 없습니다.');
  const unavailablePage = await fetch(next.origin, { signal: AbortSignal.timeout(5000) });
  assert.equal(unavailablePage.status, 200);
  assert.match(await unavailablePage.text(), /API의 정상 상태를 확인할 수 없습니다/);

  await spring.release();
  await assertJson(spring.origin + '/health', 200, { status: 'ok' });
  await assertJson(spring.origin + '/ready', 200, { status: 'ok' });
  await recheck(200, 'API 상태가 정상입니다.');
});
