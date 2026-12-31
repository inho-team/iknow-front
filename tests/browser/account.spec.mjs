import { createServer } from 'node:http';
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { listen, startExampleServer } from '../support/example-server.mjs';

test('account keyboard flow, error focus and confirmed removal', async ({ page, browserName }) => {
  let deletes = 0;
  let attempt = 0;
  const teams = [];
  const upstream = await listen(
    createServer((req, res) => {
      if (req.url.endsWith('/accounts')) {
        attempt++;
        if (attempt === 1) {
          res.writeHead(422, { 'Content-Type': 'application/problem+json' });
          res.end(JSON.stringify({ code: 'VALIDATION_FAILED', errors: [{ field: 'username', code: 'INVALID' }] }));
        } else if (attempt === 2) res.writeHead(409).end();
        else if (attempt === 3) res.writeHead(404).end();
        else res.writeHead(201).end();
      } else if (req.url.endsWith('/session')) {
        res.end(JSON.stringify({ token: 't'.repeat(43), expiresIn: 120 }));
      } else if (req.method === 'DELETE') {
        deletes++;
        res.writeHead(204).end();
      } else if (req.method === 'POST') {
        teams.push({ id: crypto.randomUUID(), name: 'Team', role: 'admin' });
        res.writeHead(201).end(JSON.stringify(teams[0]));
      } else res.end(JSON.stringify(teams));
    })
  );
  process.env.API_ORIGIN = upstream.origin;
  const app = await startExampleServer();
  process.env.WORKFLOW_WEB_ORIGIN = app.origin;
  try {
    await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'dark' });
    const response = await page.goto(app.origin + '/account');
    expect(response.headers()['content-security-policy']).toContain("frame-ancestors 'none'");
    expect(response.headers()['content-security-policy']).toContain("'nonce-");
    expect(response.headers()['permissions-policy']).toContain('camera=()');
    const button = (name) => page.getByRole('button', { name, exact: true });
    const check = async () => {
      expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id)).toEqual([]);
      const sizes = await page
        .locator('a:visible,button:visible,summary:visible,select:visible,input:visible')
        .evaluateAll((nodes) => nodes.map((node) => node.getBoundingClientRect().height));
      console.log('Target heights (CSS px)', sizes);
      expect(Math.min(...sizes)).toBeGreaterThanOrEqual(24);
      await page.evaluate(() => {
        document.documentElement.style.fontSize = '200%';
      });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await page.evaluate(() => {
        document.documentElement.style.fontSize = '';
      });
    };
    const ring = async (locator) => {
      await expect(locator).toBeFocused();
      await expect(locator).toHaveCSS('outline-style', 'solid');
    };
    await expect(button('계정 만들기')).toBeEnabled();
    await check();
    await expect(button('로그인')).toHaveCSS('transition-duration', '0s');
    await button('로그인').focus();
    await page.keyboard.press('Tab');
    await ring(button('계정 만들기'));
    await page.keyboard.press('Enter');
    const form = page.locator('form');
    await expect(form.getByRole('link', { name: '이용약관' })).toHaveAttribute('href', '/terms');
    await expect(form.getByRole('link', { name: '개인정보 처리방침' })).toHaveAttribute('href', '/privacy');
    await check();
    const user = page.locator('#username');
    const fill = async () => {
      await user.fill('member');
      await page.locator('#password').fill('sample-password');
    };
    await fill();
    // WebKit can skip links with default system keyboard navigation.
    if (browserName === 'webkit') await form.getByRole('link').first().focus();
    else await page.keyboard.press('Tab');
    await ring(form.getByRole('link').first());
    await page.getByRole('checkbox').press('Space');
    await button('가입하기').press('Enter');
    await expect(page.getByRole('main').getByRole('alert')).toContainText('입력');
    await expect(user).toBeFocused();
    await expect(user).toHaveAttribute('aria-describedby', /username-error/);
    await check();
    await button('가입하기').press('Enter');
    await expect(page.getByRole('main').getByRole('alert')).toContainText('이미 사용 중인 아이디');
    await button('가입하기').press('Enter');
    await expect(page.getByRole('main').getByRole('alert')).toContainText('가입이 닫혀');
    await button('가입하기').press('Enter');
    await expect(button('로그인')).toBeEnabled();
    await fill();
    // WebKit does not send Secure cookies to this HTTP loopback fixture.
    if (browserName === 'webkit') {
      await page.route(app.origin + '/api/v1/organizations**', async (route) => {
        const response = await route.fetch({
          headers: { ...route.request().headers(), Origin: app.origin, Cookie: '__Host-iknow=' + 't'.repeat(43) }
        });
        await route.fulfill({ response });
      });
    }
    const login = page.waitForResponse(app.origin + '/api/v1/session');
    await button('로그인').press('Enter');
    expect((await login).status()).toBe(204);
    await page.locator('#team').fill('Team');
    await button('조직 만들기').press('Enter');
    const summary = page.locator('summary');
    await expect(summary).toBeVisible();
    await button('로그아웃').focus();
    await page.keyboard.press('Tab');
    await ring(summary);
    await page.keyboard.press('Enter');
    await page.getByLabel('구성원 아이디').fill('viewer');
    await page.keyboard.press('Tab');
    await ring(page.getByRole('combobox'));
    await check();
    page.once('dialog', (dialog) => dialog.dismiss());
    await button('조직에서 제외').press('Enter');
    expect(deletes).toBe(0);
    page.once('dialog', (dialog) => dialog.accept());
    await button('조직에서 제외').press('Enter');
    await expect(page.getByRole('status')).toContainText('제외했습니다');
    expect(deletes).toBe(1);
  } finally {
    delete process.env.WORKFLOW_WEB_ORIGIN;
    delete process.env.API_ORIGIN;
    await app.close();
    await upstream.close();
  }
});
