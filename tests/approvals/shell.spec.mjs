import { buildSync } from 'esbuild';
import { resolve } from 'node:path';
import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
test('shell focus, notifications and critical action confirmation', async ({ page, browserName }) => {
  const js = buildSync({
    bundle: true,
    write: false,
    jsx: 'automatic',
    define: { 'process.env.NODE_ENV': '"production"' },
    stdin: {
      loader: 'jsx',
      resolveDir: resolve('apps/example'),
      contents: `
import {createRoot} from 'react-dom/client';
import {useState} from 'react';
import {AppShell,AccountMenu,NotificationMenu} from '@inho-team/iknow-ui/app-shell';
function Example(){
 const [unread,set]=useState(true);
 const nav=[{key:'home',label:'홈',href:'#home'}];
 return <AppShell brand="팀" nav={nav} activeKey="home" breadcrumb={nav} headerActions={<>
 <NotificationMenu items={[{id:'note',label:'검토',unread}]} onReadAll={()=>set(false)}/>
 <AccountMenu label="계정" items={[{label:'로그아웃',tone:'critical',onSelect:()=>window.sent++}]}/>
 </>}><h1>시작</h1></AppShell>
}
window.sent=0;
createRoot(document.querySelector('#app')).render(<Example/>);
`
    }
  }).outputFiles[0].text;
  await page.setContent(
    '<!doctype html><html lang="ko"><head><title>Shell</title></head><body data-iknow-base><div id="app"></div></body></html>'
  );
  for (const name of ['styles', 'components', 'base']) await page.addStyleTag({ path: 'packages/ui/' + name + '.css' });
  await page.addScriptTag({ content: js });
  const skip = page.locator('.iknow-skip-link');
  await expect(skip).toBeAttached();
  if (browserName === 'webkit') await skip.focus();
  else await page.keyboard.press('Tab');
  await expect(skip).toBeFocused();
  await skip.press('Enter');
  await expect(page.getByRole('main')).toBeFocused();
  await page.getByRole('button', { name: /알림 1/ }).press('Enter');
  await page.getByRole('button', { name: '모두 읽음' }).press('Enter');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: /알림 0/ })).toBeVisible();
  await page.getByRole('button', { name: '계정' }).press('Enter');
  await page.getByRole('menuitem').press('Enter');
  expect(await page.evaluate(() => window.sent)).toBe(0);
  await page.getByRole('dialog').getByRole('button', { name: '로그아웃' }).press('Enter');
  expect(await page.evaluate(() => window.sent)).toBe(1);
  expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id)).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
