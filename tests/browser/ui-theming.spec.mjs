import { buildSync } from 'esbuild';
import { resolve } from 'node:path';
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const variants = ['primary', 'weak', 'neutral', 'secondary', 'critical', 'ghost', 'link'];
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
import {Button} from '@inho-team/iknow-ui';
import {Dialog,Drawer,ConfirmDialog} from '@inho-team/iknow-ui/dialog';
const variants=${JSON.stringify(variants)};
const sizes=['sm','md','lg','xl','icon'];
const icon=<svg viewBox="0 0 8 8" aria-hidden="true"><circle cx="4" cy="4" r="3"/></svg>;
function Sample(){
const [modal,show]=useState('');
const props=(name)=>({open:modal===name,onClose:()=>show('')});
return <><h1>부품</h1>
<section aria-label="크기">{sizes.map(s=><Button key={s} variant="primary" size={s}>{s}</Button>)}</section>
<section aria-label="앱 모양">{variants.flatMap(v=>sizes.map(s=><Button key={v+s} className="app" variant={v} size={s} block>{v+' '+s}</Button>))}<Button asChild className="app" variant="weak"><a href="#next">링크</a></Button></section>
<section aria-label="아이콘">{variants.map(v=><Button key={v} bare size="icon" variant={v} aria-label={v+' 아이콘'}>{icon}</Button>)}<Button bare size="icon" variant="neutral" disabled aria-label="막힌 아이콘">{icon}</Button></section>
<Button disabled variant="primary">막힘</Button>
{['창','앱 창','서랍','확인','간단'].map(n=><Button key={n} onClick={()=>show(n)}>{n+' 열기'}</Button>)}
<Dialog layout="panel" title="기본 창" {...props('창')}>본문</Dialog>
<Dialog layout="panel" className="app-dialog" title="앱 창" {...props('앱 창')}>본문</Dialog>
<Drawer layout="panel" title="서랍" {...props('서랍')}>본문</Drawer>
<ConfirmDialog layout="panel" buttonSize="sm" buttonClassName="slim" title="저장할까요?" action="저장" onConfirm={()=>{}} {...props('확인')}/>
<ConfirmDialog layout="simple" critical title="장비를 삭제할까요?" description="삭제한 장비는 되돌릴 수 없습니다." action="삭제하기" onConfirm={()=>{}} {...props('간단')}/>
</>}
createRoot(document.querySelector('main')).render(<Sample/>);
`
  }
}).outputFiles[0].text;

// The reset matches what common CSS frameworks clear. App rules come last and use one class.
async function open(page, css = '') {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setContent(
    '<!doctype html><html lang="ko"><head><title>UI</title><style>*{margin:0;padding:0}h2{font-size:inherit;font-weight:inherit}</style></head><body data-iknow-base style="background:var(--iknow-bg)"><main class="iknow-shell"></main></body></html>'
  );
  for (const file of ['styles', 'base', 'components']) await page.addStyleTag({ path: 'packages/ui/' + file + '.css' });
  if (css) await page.addStyleTag({ content: css });
  await page.addScriptTag({ content: fixture });
  await expect(page.getByRole('heading', { name: '부품' })).toBeVisible();
}
const button = (scope, name) => scope.getByRole('button', { name, exact: true });
const style = (locator, ...keys) =>
  locator.evaluate((el, names) => names.map((name) => getComputedStyle(el).getPropertyValue(name)), keys);
const canHover = (page) => page.evaluate(() => matchMedia('(hover: hover) and (pointer: fine)').matches);

test('one app class overrides variants, sizes and dialog layout', async ({ page }) => {
  await open(
    page,
    `.app{background:rgb(1,2,3);color:rgb(4,5,6);border-radius:1px;font-size:19px;min-block-size:61px;padding:3px;inline-size:210px;max-inline-size:205px}
     .app:hover{background:rgb(7,8,9)}
     .app-dialog{max-inline-size:250px;border-radius:2px;padding:5px;max-block-size:300px}`
  );
  const keys = [
    'background-color',
    'color',
    'border-top-left-radius',
    'font-size',
    'min-height',
    'padding-left',
    'width'
  ];
  const expected = ['rgb(1, 2, 3)', 'rgb(4, 5, 6)', '1px', '19px', '61px', '3px', '205px'];
  const targets = await page.locator('.app').all();
  expect(targets).toHaveLength(variants.length * 5 + 1);
  for (const target of targets) expect(await style(target, ...keys)).toEqual(expected);
  const weak = button(page, 'weak md');
  await weak.hover();
  await expect.poll(() => style(weak, 'background-color', 'color')).toEqual(['rgb(7, 8, 9)', 'rgb(4, 5, 6)']);
  await button(page, '앱 창 열기').press('Enter');
  const dialog = page.getByRole('dialog');
  expect(await style(dialog, 'width', 'border-top-left-radius', 'padding-left', 'max-height')).toEqual([
    '250px',
    '2px',
    '5px',
    '300px'
  ]);
});

test('button variables default to the previous look and apply per size and state', async ({ page }) => {
  await open(page);
  const look = async (name) => style(button(page, name), 'height', 'border-top-left-radius', 'font-size');
  const compact = page.viewportSize().width < 768;
  expect(await look('sm')).toEqual([compact ? '44px' : '32px', '10px', '14px']);
  expect(await look('xl')).toEqual(['56px', '10px', '16px']);
  expect(await style(button(page, '막힘'), 'color')).toEqual(['rgb(62, 87, 128)']);
  await page.addStyleTag({
    content: `:root{--iknow-button-radius-sm:6px;--iknow-button-font-size-sm:15px;--iknow-button-radius-xl:12px;--iknow-button-font-size-xl:17px;
      --iknow-button-press-scale:0.96;--iknow-button-focus-offset:2px;--iknow-button-ink-disabled:rgb(9,9,9)}
      .iknow-ui-button[data-variant='primary']{--iknow-button-ink-hover:rgb(1,1,1);--iknow-button-ink-pressed:rgb(2,2,2)}`
  });
  expect((await look('sm')).slice(1)).toEqual(['6px', '15px']);
  expect((await look('md')).slice(1)).toEqual(['10px', '16px']);
  expect((await look('xl')).slice(1)).toEqual(['12px', '17px']);
  expect(await style(button(page, '막힘'), 'color')).toEqual(['rgb(9, 9, 9)']);
  const target = button(page, 'lg');
  await target.press('Shift');
  expect(await style(target, 'outline-style', 'outline-offset')).toEqual(['solid', '2px']);
  await target.hover();
  await expect
    .poll(() => style(target, 'color', 'scale'))
    .toEqual([(await canHover(page)) ? 'rgb(1, 1, 1)' : 'rgb(255, 255, 255)', 'none']);
  await page.mouse.down();
  await expect.poll(() => style(target, 'color', 'scale')).toEqual(['rgb(2, 2, 2)', '0.96']);
  await page.mouse.up();
});

test('block padding keeps each size default until an ancestor sets it', async ({ page }) => {
  await open(page);
  const read = async () => {
    const values = [];
    for (const size of ['sm', 'md', 'lg', 'xl', 'icon'])
      values.push((await style(button(page, size), 'padding-top', 'padding-bottom')).join(' '));
    return values;
  };
  expect(await read()).toEqual(['2px 2px', '4px 4px', '8px 8px', '8px 8px', '0px 0px']);
  expect(await style(button(page, '창 열기'), 'padding-top')).toEqual(['8px']);
  await page.addStyleTag({ content: 'main{--iknow-button-padding-block:5px}' });
  expect(await read()).toEqual(Array(5).fill('5px 5px'));
  expect(await style(button(page, '창 열기'), 'padding-top')).toEqual(['5px']);
});

test('press scale skips link and bare buttons, and ink fades with the face', async ({ page }) => {
  await open(page, ':root{--iknow-button-press-scale:0.96}');
  for (const [name, scale] of [
    ['weak md', '0.96'],
    ['link md', 'none'],
    ['weak 아이콘', 'none']
  ]) {
    const target = button(page, name);
    await target.hover();
    await page.mouse.down();
    await expect.poll(() => style(target, 'scale'), name).toEqual([scale]);
    await page.mouse.up();
  }
  const motion = () => style(button(page, 'md'), 'transition-property', 'transition-duration');
  expect(await motion()).toEqual(['background-color, color, scale', '0s']);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  expect(await motion()).toEqual(['background-color, color, scale', '0.15s']);
});

test('bare icon buttons never draw a face and keep icon contrast', async ({ page }) => {
  await open(page, `.iknow-ui-button[data-variant='primary']{--iknow-button-background:red;--iknow-button-ink:white}`);
  const face = ['background-color', 'border-top-color'];
  const clear = ['rgba(0, 0, 0, 0)', 'rgba(0, 0, 0, 0)'];
  for (const colorScheme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme });
    for (const name of variants) {
      const target = button(page, name + ' 아이콘');
      await target.hover();
      expect(await style(target, ...face), name).toEqual(clear);
      await page.mouse.down();
      expect(await style(target, ...face), name + ' pressed').toEqual(clear);
      await page.mouse.up();
      const ratio = await target.evaluate((el) => {
        const canvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
        const light = (color) => {
          canvas.fillStyle = color;
          canvas.fillRect(0, 0, 1, 1);
          const [r, g, b] = [...canvas.getImageData(0, 0, 1, 1).data].map((v) =>
            v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4
          );
          return 0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05;
        };
        const pair = [light(getComputedStyle(el).color), light(getComputedStyle(document.body).backgroundColor)];
        return Math.max(...pair) / Math.min(...pair);
      });
      expect(ratio, colorScheme + ' ' + name).toBeGreaterThan(3);
    }
    expect(await style(button(page, '막힌 아이콘'), ...face)).toEqual(clear);
  }
});

test('hover faces stay off for touch input', async ({ browser, browserName }) => {
  test.skip(browserName !== 'chromium', 'Only Chromium emulates a touch-only pointer here');
  const context = await browser.newContext({ isMobile: true, hasTouch: true, viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await open(page);
  expect(await canHover(page)).toBe(false);
  const target = button(page, 'lg');
  const rest = await style(target, 'background-color');
  await target.hover();
  expect(await style(target, 'background-color')).toEqual(rest);
  await page.mouse.down();
  expect(await style(target, 'background-color')).not.toEqual(rest);
  await page.mouse.up();
  await context.close();
});

test('dialogs stay centered with a bold title after a CSS reset', async ({ page }) => {
  await open(page);
  const dialog = page.getByRole('dialog');
  const { width, height } = page.viewportSize();
  await button(page, '창 열기').press('Enter');
  const box = await dialog.boundingBox();
  expect(Math.abs(box.x * 2 + box.width - width)).toBeLessThanOrEqual(1);
  expect(Math.abs(box.y * 2 + box.height - height)).toBeLessThanOrEqual(1);
  expect(await style(dialog.getByRole('heading'), 'font-weight')).toEqual(['700']);
  await page.addStyleTag({
    content: ':root{--iknow-dialog-title-weight:600;--iknow-dialog-backdrop:rgb(1 2 3 / 50%)}'
  });
  expect(await style(dialog.getByRole('heading'), 'font-weight')).toEqual(['600']);
  expect(await dialog.evaluate((el) => getComputedStyle(el, '::backdrop').backgroundColor)).toBe('rgba(1, 2, 3, 0.5)');
  await page.keyboard.press('Escape');
  await button(page, '서랍 열기').press('Enter');
  const drawer = await dialog.boundingBox();
  expect(Math.round(drawer.x + drawer.width)).toBe(width);
  expect(Math.round(drawer.y + drawer.height)).toBe(height);
});

test('confirmations accept button looks and a simple layout', async ({ page }) => {
  await open(page, '.slim{font-weight:500}');
  const dialog = page.getByRole('dialog');
  const compact = page.viewportSize().width < 768;
  await button(page, '확인 열기').press('Enter');
  for (const name of ['취소', '저장']) {
    expect(await style(button(dialog, name), 'height', 'font-weight')).toEqual([compact ? '44px' : '32px', '500']);
  }
  await page.keyboard.press('Escape');
  await button(page, '간단 열기').press('Enter');
  await expect(button(dialog, '취소')).toBeFocused();
  await expect(dialog).toHaveAccessibleDescription('삭제한 장비는 되돌릴 수 없습니다.');
  const boxes = [];
  for (const name of ['취소', '삭제하기']) boxes.push(await button(dialog, name).boundingBox());
  expect(boxes[0].width).toBeCloseTo(boxes[1].width, 0);
  expect(boxes[0].y).toBeCloseTo(boxes[1].y, 0);
  // Short labels still share a row at 320px when the app keeps wider margins around the dialog.
  await page.setViewportSize({ width: 320, height: 640 });
  await page.addStyleTag({ content: 'dialog{--iknow-dialog-width:17rem}' });
  const [cancel, remove] = [await button(dialog, '취소').boundingBox(), await button(dialog, '삭제하기').boundingBox()];
  expect(cancel.y).toBeCloseTo(remove.y, 0);
  expect(cancel.width).toBeCloseTo(remove.width, 0);
  expect(await style(dialog.locator('footer'), 'border-top-width')).toEqual(['0px']);
  expect(await style(dialog.locator('header'), 'border-bottom-width')).toEqual(['0px']);
  for (const colorScheme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme });
    const { violations } = await new AxeBuilder({ page }).include('dialog[open]').analyze();
    expect(violations.flatMap((v) => v.nodes.map((n) => [v.id, n.target, n.failureSummary]))).toEqual([]);
  }
});
