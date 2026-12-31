import { budget, checkResponse } from '../tools/contract.mjs';
import { chromium, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import test from 'node:test';
import { startExampleServer } from './support/example-server.mjs';
import { startSpring } from './support/spring.mjs';

if (process.env.GITHUB_ACTIONS === 'true') {
  assert.equal(process.env.TEST_WORKFLOWS, '1', 'Enable account and report checks in GitHub Actions.');
  assert.equal(process.env.TEST_WORKFLOW_LOAD, '1', 'Enable the bounded fixture load check in GitHub Actions.');
}

test(
  'Next forwards authenticated note and report operations to Spring',
  {
    skip: process.env.TEST_WORKFLOWS !== '1'
  },
  async (t) => {
    const token = crypto.randomUUID();
    const spring = await startSpring(resolve(process.env.SPRING_BOOT_JAR), t, token);
    process.env.API_ORIGIN = spring.origin;
    const next = await startExampleServer();
    t.after(next.close);
    process.env.WORKFLOW_WEB_ORIGIN = next.origin;
    t.after(() => {
      delete process.env.WORKFLOW_WEB_ORIGIN;
    });
    const url = next.origin + '/api/v1/notes';
    const headers = {
      Cookie: '__Host-iknow=' + token,
      Origin: next.origin,
      'Content-Type': 'application/json',
      'Idempotency-Key': crypto.randomUUID()
    };
    const create = { method: 'POST', headers, body: JSON.stringify({ title: 'first' }) };
    assert.equal((await fetch(url, { ...create, headers: { Origin: next.origin } })).status, 401);
    assert.equal((await fetch(url, { ...create, headers: { ...headers, Origin: 'https://other.test' } })).status, 403);
    const saved = await fetch(url, create);
    assert.equal(saved.status, 201);
    const note = checkResponse('Note', await saved.json());
    assert.deepEqual(await (await fetch(url, create)).json(), note);
    const item = url + '/' + note.id;
    const edit = {
      method: 'PATCH',
      headers: { ...headers, 'If-Match': saved.headers.get('etag') },
      body: JSON.stringify({ title: 'updated' })
    };
    assert.equal((await fetch(item, edit)).status, 200);
    assert.equal((await fetch(item, edit)).status, 412);
    assert.equal((await (await fetch(item, { headers })).json()).title, 'updated');
    const jobs = next.origin + '/api/v1/report-jobs';
    const job = await fetch(jobs, { ...create, body: JSON.stringify({ reportId: note.id }) });
    assert.equal(job.status, 202);
    const { id } = await job.json();
    const report = jobs + '/' + id;
    await assertReport(report, headers, 'updated');

    for (let i = 1; i <= 5; i++) {
      const retry = await fetch(jobs, { ...create, body: JSON.stringify({ reportId: note.id }) });
      assert.equal(retry.status, i === 5 ? 429 : 202);
      if (i === 5) assert.ok(Number(retry.headers.get('retry-after')) > 0);
    }

    const root = next.origin + '/api/v1/';
    const credentials = { username: 'member', password: crypto.randomUUID() };
    const auth = {
      method: 'POST',
      headers: { Origin: next.origin, 'Content-Type': 'application/json' },
      body: JSON.stringify(credentials)
    };
    assert.equal((await fetch(root + 'accounts', auth)).status, 201);
    const login = await fetch(root + 'session', auth);
    assert.equal(login.status, 204);
    assert.equal(await login.text(), '');
    const cookie = login.headers.get('set-cookie');
    for (const item of ['Secure', 'HttpOnly', 'SameSite=Lax', 'Path=/']) assert.ok(cookie.includes(item));
    const session = { ...headers, Cookie: cookie.split(';')[0] };
    const org = await fetch(root + 'organizations', { ...create, headers: session, body: '{"name":"Team"}' });
    assert.equal(org.status, 201);
    const team = (await org.json()).id;
    const scope = { ...session, 'X-Organization-Id': team };
    const doc = await fetch(url, { ...create, headers: scope });
    assert.equal(doc.status, 201);
    const orgNote = (await doc.json()).id;
    assert.equal((await fetch(url + '/' + orgNote, { headers: session })).status, 404);
    assert.equal((await fetch(url + '/' + orgNote, { headers: scope })).status, 200);
    const logout = await fetch(root + 'session', { method: 'DELETE', headers: session });
    assert.equal(logout.status, 204);
    assert.match(logout.headers.get('set-cookie'), /Max-Age=0/);
    assert.equal((await fetch(url + '/' + orgNote, { headers: scope })).status, 401);

    const browser = await chromium.launch();
    t.after(() => browser.close());
    const context = await browser.newContext({ viewport: { width: 320, height: 720 } });
    const page = await context.newPage();
    assert.equal((await page.goto(next.origin + '/account')).status(), 200);
    await page.getByRole('button', { name: '계정 만들기' }).click();
    await page.getByLabel('아이디', { exact: true }).fill('viewer');
    await page.getByLabel('비밀번호', { exact: true }).fill(crypto.randomUUID());
    await page.getByRole('checkbox').check();
    await page.getByRole('button', { name: '가입하기' }).click();
    await expect(page.getByRole('status')).toContainText('계정을 만들었습니다.');
    await page.getByLabel('아이디', { exact: true }).fill(credentials.username);
    await page.getByLabel('비밀번호', { exact: true }).fill(credentials.password);
    await page.getByRole('button', { name: '로그인', exact: true }).click();
    await expect(page.getByText('Team', { exact: true })).toBeVisible({ timeout: 15000 });
    assert.equal(await page.evaluate(() => document.cookie.includes('__Host-iknow')), false);
    await page.getByText('구성원 권한 관리').click();
    await page.getByLabel('구성원 아이디').fill('viewer');
    await page.getByRole('button', { name: '권한 변경' }).click();
    await expect(page.getByRole('status')).toContainText('구성원 권한을 변경했습니다.');
    await page.getByLabel('새 조직 이름').fill('Dev');
    await page.getByRole('button', { name: '조직 만들기' }).click();
    await expect(page.getByText('Dev', { exact: true })).toBeVisible();
    await page.reload();
    await expect(page.getByText('Dev', { exact: true })).toBeVisible();
    assert.deepEqual(
      (await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id),
      []
    );
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    page.once('dialog', (dialog) => dialog.accept());
    await page.getByRole('button', { name: '로그아웃' }).click();
    await expect(page.getByLabel('비밀번호', { exact: true })).toBeVisible();
    assert.equal(
      (await page.context().cookies()).some((c) => c.name === '__Host-iknow'),
      false
    );
  }
);

test(
  'bounded local load keeps a single result per operation',
  {
    skip: process.env.TEST_WORKFLOW_LOAD !== '1'
  },
  async (t) => {
    const token = crypto.randomUUID();
    const spring = await startSpring(resolve(process.env.SPRING_BOOT_JAR), t, token);
    const account = {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'load_' + crypto.randomUUID(), password: crypto.randomUUID() })
    };
    assert.equal((await fetch(spring.origin + '/api/v1/accounts', account)).status, 201);
    const session = await fetch(spring.origin + '/api/v1/session', account);
    assert.equal(session.status, 200);
    const second = (await session.json()).token;
    const durations = [];
    const ids = new Set();
    for (let batch = 0; batch < 10; batch++) {
      const key = crypto.randomUUID();
      const replies = await Promise.all(
        Array.from({ length: 8 }, async () => {
          const start = performance.now();
          const response = await fetch(spring.origin + '/api/v1/notes', {
            method: 'POST',
            redirect: 'error',
            signal: AbortSignal.timeout(10_000),
            headers: {
              Authorization: 'Bearer ' + (batch % 2 ? second : token),
              'Content-Type': 'application/json',
              'Idempotency-Key': key
            },
            body: JSON.stringify({ title: 'batch-' + batch })
          });
          assert.equal(response.status, 201);
          const note = await response.json();
          assert.equal(note.title, 'batch-' + batch);
          durations.push(performance.now() - start);
          return note.id;
        })
      );
      assert.equal(new Set(replies).size, 1);
      ids.add(replies[0]);
    }
    assert.equal(ids.size, 10);
    budget(durations);
    durations.sort((a, b) => a - b);
    t.diagnostic(
      '80 responses, concurrency 8, p50=' +
        durations[39].toFixed(1) +
        ' ms, p95=' +
        durations[75].toFixed(1) +
        ' ms, max=' +
        durations[79].toFixed(1) +
        ' ms'
    );
  }
);

async function assertReport(url, headers, title) {
  const deadline = Date.now() + 15000;
  while (Date.now() < deadline) {
    const response = await fetch(url, { headers });
    assert.equal(response.status, 200);
    const status = checkResponse('Job', await response.json()).status;
    if (status === 'succeeded') {
      const result = await fetch(url + '/result', { headers });
      assert.equal(result.status, 200);
      assert.equal(checkResponse('Report', await result.json()).title, title);
      return;
    }
    assert.equal(status, 'queued');
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  assert.fail('Report was not ready in 15 seconds');
}
