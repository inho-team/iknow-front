import { buildSync } from 'esbuild';
import { resolve } from 'node:path';
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const fixture = buildSync({
  bundle: true,
  write: false,
  jsx: 'automatic',
  define: { 'process.env.NODE_ENV': '"production"' },
  stdin: {
    resolveDir: resolve('apps/example'),
    loader: 'jsx',
    contents: `
import {useState} from 'react';
import {createRoot} from 'react-dom/client';
import {Badge,Banner,Button,EmptyState,ErrorState} from '@inho-team/iknow-ui';
window.calls=[];
const log=(name)=>()=>{window.calls.push(name)};
const variants=['primary','weak','neutral','secondary','critical','ghost','link'];
function Sample(){
const [loading,load]=useState(false);
return <><h1>부품</h1>
<section aria-label="기본"><Button>기본</Button><Button disabled>기본 비활성</Button></section>
<section aria-label="모양">{variants.map(v=><Button key={v} variant={v} onClick={log(v)}>{v}</Button>)}</section>
<section aria-label="비활성">{variants.map(v=><Button key={v} variant={v} disabled onClick={log(v)}>{v+' 비활성'}</Button>)}</section>
<section aria-label="크기">{['sm','md','lg'].map(s=><Button key={s} size={s}>{s}</Button>)}<Button size="icon" variant="ghost" aria-label="검색" aria-pressed="true"><svg viewBox="0 0 8 8"><circle cx="4" cy="4" r="3"/></svg></Button></section>
<form onSubmit={e=>{e.preventDefault();window.calls.push('submit');load(true)}}><label>이름 <input name="name"/></label><Button type="submit" variant="secondary" loading={loading}>저장</Button></form>
<Button loading loadingLabel="보내는 중">보내기</Button>
<Button asChild variant="primary" onClick={log('outer')}><a href="#next" onClick={log('inner')}>다음</a></Button>
<Button asChild disabled onClick={log('blocked')}><a href="#blocked">막힘</a></Button>
<p>{['neutral','info','positive','warning','critical'].map(t=><Badge key={t} tone={t}>{t}</Badge>)}</p>
{['info','warning','critical'].map(t=><Banner key={t} tone={t} title={t+' 제목'} action={<Button size="sm" variant="secondary">{t+' 확인'}</Button>}>설명</Banner>)}
<EmptyState variant="card" title="항목이 없습니다." description="새 항목을 추가해 보세요."/>
<EmptyState variant="center" titleAs="p" title="결과가 없습니다."/>
<ErrorState variant="card" title="목록을 불러오지 못했습니다." retry={log('retry')} action={<Button variant="link">목록으로 이동</Button>}>잠시 후 다시 시도해 주세요.</ErrorState>
</>}
createRoot(document.querySelector('main')).render(<Sample/>);
`
  }
}).outputFiles[0].text;

async function open(page) {
  await page.setContent(
    '<!doctype html><html lang="ko"><head><title>UI</title></head><body data-iknow-base style="background:var(--iknow-bg)"><main></main></body></html>'
  );
  for (const file of ['styles', 'base', 'components']) await page.addStyleTag({ path: 'packages/ui/' + file + '.css' });
  await page.addScriptTag({ content: fixture });
  await expect(page.getByRole('heading', { name: '부품' })).toBeVisible();
}
const named = (page, name) => page.getByRole('button', { name, exact: true });
const calls = (page) => page.evaluate(() => window.calls);

test('buttons keep focus and block repeated work while loading', async ({ page }) => {
  await open(page);
  const primary = named(page, 'primary');
  await primary.press('Enter');
  await primary.press('Space');
  expect(await calls(page)).toEqual(['primary', 'primary']);
  for (const name of ['primary', 'weak', 'neutral', 'secondary', 'critical', 'ghost', 'link']) {
    const button = named(page, name);
    // Keyboard input above keeps the page in the focus-visible modality.
    await button.focus();
    const style = await button.evaluate((el) => {
      const { outlineStyle, outlineWidth } = getComputedStyle(el);
      return outlineStyle + ' ' + outlineWidth;
    });
    expect(style, name).toBe('solid 2px');
    await expect(named(page, name + ' 비활성')).toBeDisabled();
  }
  await page.evaluate(() => (window.calls = []));
  const save = named(page, '저장');
  const width = (await save.boundingBox()).width;
  await save.press('Enter');
  await expect(save).toHaveAttribute('aria-busy', 'true');
  await expect(save).toBeFocused();
  expect((await save.boundingBox()).width).toBeCloseTo(width, 1);
  await save.press('Enter');
  await page.getByRole('textbox', { name: '이름' }).press('Enter');
  expect(await calls(page)).toEqual(['submit']);
  await expect(named(page, '보내는 중')).toHaveAttribute('aria-disabled', 'true');
});

test('links styled as buttons run both handlers and respect disabled', async ({ page }) => {
  await open(page);
  await page.getByRole('link', { name: '다음' }).press('Enter');
  expect(await calls(page)).toEqual(['inner', 'outer']);
  expect(await page.evaluate(() => location.hash)).toBe('#next');
  await page.getByRole('link', { name: '막힘' }).press('Enter');
  expect(await calls(page)).toEqual(['inner', 'outer']);
  expect(await page.evaluate(() => location.hash)).toBe('#next');
});

test('themes, sizes and overrides hold in every engine', async ({ page }) => {
  await open(page);
  // Firefox reports sub-pixel float noise such as 44.00000762939453.
  const box = async (name) => Math.round((await named(page, name).boundingBox()).height * 100) / 100;
  const compact = page.viewportSize().width < 768;
  expect(await box('기본')).toBe(44);
  expect(await box('sm')).toBe(compact ? 44 : 32);
  expect(await box('md')).toBe(compact ? 44 : 40);
  expect(await box('lg')).toBe(48);
  expect((await named(page, '검색').boundingBox()).width).toBeCloseTo(44, 2);
  for (const colorScheme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const violations = async () =>
      (await new AxeBuilder({ page }).analyze()).violations.flatMap((v) =>
        v.nodes.map((n) => [v.id, n.target, n.failureSummary])
      );
    expect(await violations()).toEqual([]);
    for (const name of ['weak', 'neutral', 'secondary', 'critical', 'ghost', 'link']) {
      await named(page, name).hover();
      const results = await new AxeBuilder({ page })
        .include('section[aria-label="모양"]')
        .withRules('color-contrast')
        .analyze();
      expect(results.violations, colorScheme + ' ' + name + ' hover').toEqual([]);
    }
  }
  await page.addStyleTag({
    content: `main{--iknow-button-height:3.5rem;--iknow-button-background:rgb(1,2,3)}
      .iknow-ui-button[data-variant='weak']{--iknow-button-background:rgb(4,5,6);--iknow-button-radius:0px}`
  });
  const look = (name) =>
    named(page, name).evaluate((el) => {
      const style = getComputedStyle(el);
      return [style.backgroundColor, style.borderTopLeftRadius];
    });
  await page.mouse.move(0, 0);
  expect(await look('기본')).toEqual(['rgb(1, 2, 3)', '10px']);
  expect(await look('weak')).toEqual(['rgb(4, 5, 6)', '0px']);
  expect(await box('기본')).toBe(56);
});
