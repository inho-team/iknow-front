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
import {Button,TextField} from '@inho-team/iknow-ui';
import {Dialog,Drawer,ConfirmDialog} from '@inho-team/iknow-ui/dialog';
import {Select} from '@inho-team/iknow-ui/select';
import {Tabs} from '@inho-team/iknow-ui/tabs';
import {Toast} from '@inho-team/iknow-ui/toast';
window.calls=[];
const log=(name)=>{window.calls.push(name)};
function Sample(){
const [modal,show]=useState(''),[locked,lock]=useState(false),[tab,change]=useState('a'),[error,fail]=useState(),[items,set]=useState([]);
const close=()=>{log('close');show('')};
const dismiss=(id)=>set(list=>list.filter(x=>x.id!==id));
window.notify=(n)=>set(list=>[...list,n]);
window.lock=lock;
return <><h1>업무</h1>
{['편집','상세','삭제','저장','기본'].map(n=><Button key={n} onClick={()=>show(n)}>{n}</Button>)}
<Button id="other">다른 위치</Button>
<Dialog layout="panel" open={modal==='편집'} onClose={close} title="장비 편집" closeOnBackdrop closeDisabled={locked} restoreFocus={()=>document.getElementById('other')} footer={<Button onClick={close}>적용</Button>}>
 <TextField label="장비 이름" defaultValue="모니터"/>{Array.from({length:30},(_,i)=><p key={i}>내용 {i}</p>)}
</Dialog>
<Drawer layout="panel" open={modal==='상세'} onClose={close} closeLabel="상세 닫기" title="장비 상세"><p>내용</p></Drawer>
<ConfirmDialog layout="panel" critical open={modal==='삭제'} title="장비를 삭제할까요?" description="삭제한 장비는 되돌릴 수 없습니다." action="삭제하기" cancelLabel="유지하기" onClose={close} onConfirm={()=>log('confirm')}/>
<ConfirmDialog layout="panel" open={modal==='저장'} target="장비" action="저장하기" closeOnConfirm={false} onClose={close} onConfirm={()=>log('confirm')}/>
<Dialog open={modal==='기본'} onClose={close} title="기본 창">본문</Dialog>
<Select layout="field" label="부서" hint="소속을 고르세요." error={error} onChange={()=>fail('다시 골라 주세요.')}><option>개발</option><option>운영</option></Select>
<Tabs variant="line" label="상태" value={tab} onChange={change} items={[{id:'a',label:<>전체 <span>9</span></>,panel:'전체 목록'},{id:'b',label:'완료',panel:'완료 목록'},{id:'c',label:'보류',panel:'보류 목록'}]}/>
<Toast variant="inverse" placement="bottom" closeButton={false} pauseWhenHidden duration={600} items={items} onDismiss={dismiss}/>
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
  await expect(page.getByRole('heading', { name: '업무' })).toBeVisible();
}
const button = (scope, name) => scope.getByRole('button', { name, exact: true });
const calls = (page) => page.evaluate(() => window.calls.splice(0));
async function accessible(page) {
  for (const colorScheme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.flatMap((v) => v.nodes.map((n) => [v.id, n.target, n.failureSummary]))).toEqual([]);
  }
}

test('panel dialogs manage focus, backdrop and a blocked close', async ({ page }) => {
  await open(page);
  const dialog = page.getByRole('dialog');
  await button(page, '편집').press('Enter');
  await expect(page.getByRole('heading', { name: '장비 편집' })).toBeFocused();
  await accessible(page);
  const box = await dialog.boundingBox();
  const footer = await button(dialog, '적용').boundingBox();
  expect(footer.y + footer.height).toBeLessThanOrEqual(box.y + box.height);

  await page.evaluate(() => window.lock(true));
  await expect(button(dialog, '닫기')).toHaveAttribute('aria-disabled', 'true');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await page.mouse.click(2, 2);
  await expect(dialog).toBeVisible();
  expect(await calls(page)).toEqual([]);
  await page.evaluate(() => window.lock(false));
  await expect(button(dialog, '닫기')).not.toHaveAttribute('aria-disabled', 'true');

  // Dragging from inside the dialog onto the backdrop must not discard input.
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(2, 2);
  await page.mouse.up();
  await expect(dialog).toBeVisible();
  await page.mouse.click(2, 2);
  await expect(dialog).toBeHidden();
  await expect(page.locator('#other')).toBeFocused();
  expect(await calls(page)).toEqual(['close']);

  await button(page, '기본').press('Enter');
  await page.mouse.click(2, 2);
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(button(page, '기본')).toBeFocused();
});

test('panel drawers and confirmations start and end on the expected control', async ({ page }) => {
  await open(page);
  const dialog = page.getByRole('dialog');
  await button(page, '상세').press('Enter');
  await accessible(page);
  const box = await dialog.boundingBox();
  const { width, height } = page.viewportSize();
  expect(Math.round(box.x + box.width)).toBe(width);
  expect(Math.round(box.y + box.height)).toBe(height);
  // Narrow drawers follow their content; wide drawers fill the viewport height.
  if (width < 768) expect(box.height).toBeLessThan(height / 2);
  else expect(Math.round(box.height)).toBe(height);
  await button(dialog, '상세 닫기').press('Enter');
  await expect(button(page, '상세')).toBeFocused();
  await calls(page);

  await button(page, '삭제').press('Enter');
  await expect(button(dialog, '유지하기')).toBeFocused();
  await expect(dialog).toHaveAccessibleDescription('삭제한 장비는 되돌릴 수 없습니다.');
  await accessible(page);
  await button(dialog, '삭제하기').press('Enter');
  await expect(dialog).toBeHidden();
  expect(await calls(page)).toEqual(['confirm', 'close']);

  await button(page, '저장').press('Enter');
  await expect(button(dialog, '저장하기')).toBeFocused();
  await page.keyboard.press('Enter');
  expect(await calls(page)).toEqual(['confirm']);
  await expect(dialog).toBeVisible();
  await button(dialog, '취소').press('Enter');
  await expect(button(page, '저장')).toBeFocused();
});

test('fields, line tabs and placed toasts stay operable', async ({ page }) => {
  await open(page);
  const select = page.getByRole('combobox', { name: '부서' });
  await select.focus();
  await select.selectOption('운영');
  await expect(select).toHaveAccessibleDescription('소속을 고르세요. 다시 골라 주세요.');
  await expect(select).toBeFocused();
  await expect(select).toHaveValue('운영');

  await page.getByRole('tab', { name: '전체 9' }).press('ArrowLeft');
  await expect(page.getByRole('tab', { name: '보류' })).toBeFocused();
  await page.keyboard.press('Home');
  await expect(page.getByRole('tab', { name: '전체 9' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('tabpanel')).toHaveText('전체 목록');

  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => window.away ?? false });
    window.notify({ id: '1', tone: 'success', message: '저장했습니다.' });
  });
  await expect(page.getByRole('status')).toHaveText('저장했습니다.');
  await expect(button(page, '저장했습니다. 닫기')).toHaveCount(0);
  await page.evaluate(() => {
    window.away = true;
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.waitForTimeout(900);
  await expect(page.getByRole('status')).toHaveCount(1);
  await page.evaluate(() => {
    window.away = false;
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(page.getByRole('status')).toHaveCount(0);

  await page.evaluate(() =>
    window.notify({
      id: '2',
      tone: 'error',
      message: '보내지 못했습니다.',
      action: { label: '다시 보내기', onClick: () => window.calls.push('action') }
    })
  );
  await page.waitForTimeout(900);
  const toast = page.locator('.iknow-toast');
  await expect(toast).toBeInViewport({ ratio: 1 });
  await button(page, '다시 보내기').press('Enter');
  expect(await calls(page)).toEqual(['action']);
  const colors = await button(page, '다시 보내기').evaluate((el) => {
    const style = getComputedStyle(el);
    return [style.outlineStyle, style.outlineColor === style.color];
  });
  expect(colors).toEqual(['solid', true]);
  await accessible(page);
  await button(page, '보내지 못했습니다. 닫기').press('Enter');
  await expect(toast).toHaveCount(0);
});
