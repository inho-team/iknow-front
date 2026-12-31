import { createServer } from 'node:http';
import { gzipSync } from 'node:zlib';
import { expect, test } from '@playwright/test';
import { listen, startExampleServer } from '../support/example-server.mjs';
import { enforce } from '../../tools/budget.mjs';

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
  const observer = new MutationObserver(() => {
    const status = document.querySelector('[role=status]');
    if (!status?.getClientRects().length) return;
    if (status.textContent.includes('기다리고')) stats.shell ??= performance.now();
    if (status.textContent.includes('확인 실패')) stats.failure ??= performance.now();
  });
  observer.observe(document, { childList: true, subtree: true, attributes: true });
}

async function measure(browser, origin, scenario) {
  const context = await browser.newContext();
  try {
    const account = scenario === 'account';
    if (account)
      await context.addCookies([
        { name: '__Host-iknow', value: crypto.randomUUID(), url: origin.replace('http:', 'https:') + '/' }
      ]);
    const page = await context.newPage();
    const resources = [];
    page.on('response', (response) => resources.push(response));
    await page.addInitScript(observe);
    const response = await page.goto(origin + (account ? '/account' : '/'), { waitUntil: 'commit' });
    expect(response.status()).toBe(200);
    if (account) await expect(page.getByRole('heading', { name: '내 조직' })).toBeVisible();
    else {
      const status = page.getByRole('status');
      if (scenario === 'stall') await expect(status).toContainText('기다리고');
      await expect(status).toContainText(scenario === 'stall' ? '확인 실패' : 'API 상태가 정상입니다.');
    }
    await page.waitForLoadState('networkidle');
    await page.waitForFunction(() => window.metrics.lcp > 0);
    const values = await page.evaluate(() => {
      const { tasks, ...data } = window.metrics;
      const fcp = performance.getEntriesByName('first-contentful-paint')[0].startTime;
      const tbt = tasks.reduce(
        (total, [start, duration]) => total + Math.max(0, start + duration - Math.max(start, fcp) - 50),
        0
      );
      return { ...data, tbt, ttfb: performance.getEntriesByType('navigation')[0].responseStart };
    });
    expect(values.ttfb).toBeGreaterThan(0);
    if (scenario === 'stall') {
      expect(values.shell).toBeLessThan(values.failure);
      expect(values.failure).toBeGreaterThanOrEqual(2900);
    }
    const sizes = await Promise.all(resources.map(async (resource) => gzipSync(await resource.body()).length));
    return { ...values, bytes: sizes.reduce((a, b) => a + b, 0) };
  } finally {
    await context.close();
  }
}

test('production navigation budgets use three cold browser contexts', async ({ browser }) => {
  let stalled = false;
  const upstream = await listen(
    createServer((req, res) => {
      if (stalled && req.url === '/ready') return;
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(req.url === '/ready' ? '{"status":"ok"}' : '[]');
    })
  );
  process.env.API_ORIGIN = upstream.origin;
  process.env.API_HEALTH_MODE = 'readiness';
  const app = await startExampleServer();
  process.env.WORKFLOW_WEB_ORIGIN = app.origin;
  try {
    for (const scenario of ['home', 'account', 'stall']) {
      stalled = scenario === 'stall';
      const samples = [];
      for (let i = 0; i < 3; i++) samples.push(await measure(browser, app.origin, scenario));
      const median = Object.fromEntries(
        Object.keys(samples[0]).map((key) => [key, samples.map((row) => row[key]).sort((a, b) => a - b)[1]])
      );
      console.log('Navigation median', scenario, JSON.stringify(median));
      enforce(median, {
        ttfb: 800,
        lcp: 2500,
        cls: 0.1,
        tbt: 200,
        bytes: scenario === 'account' ? 202000 : 199000,
        ...(stalled ? { shell: 1000, failure: 4000 } : {})
      });
    }
  } finally {
    await app.close();
    await upstream.close();
  }
});
