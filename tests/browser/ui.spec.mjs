import { buildSync } from 'esbuild';
import { resolve } from 'node:path';
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
test('UI subpaths support keyboard, native modal focus, sorting and notification', async ({ page }) => {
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
 import {Grid,Container,Stack} from '@inho-team/iknow-ui/layout';
 import {DataTable} from '@inho-team/iknow-ui/table';
 import {Tabs} from '@inho-team/iknow-ui/tabs';
 import {Select} from '@inho-team/iknow-ui/select';
 import {ConfirmDialog,Drawer} from '@inho-team/iknow-ui/dialog';
 import {Toast} from '@inho-team/iknow-ui/toast';
 import {Skeleton} from '@inho-team/iknow-ui/skeleton';
 function Sample(){
 const [tab,change]=useState('a'),[modal,show]=useState(''),[sort,order]=useState(),[items,set]=useState([{id:'1',tone:'info',message:'저장됨'}]);
 const close=()=>show('');
 return <Container><Stack><h1>구매</h1>
 <Grid><Button onClick={()=>show('confirm')}>삭제</Button><Button onClick={()=>show('drawer')}>보기</Button></Grid>
 <ConfirmDialog target="장비" action="삭제" critical open={modal==='confirm'} onClose={close} onConfirm={close}/>
 <Drawer open={modal==='drawer'} onClose={close} title="상세"><p>상세 정보</p></Drawer>
 <Tabs value={tab} onChange={change} label="상태" items={[{id:'a',label:'전체',panel:'전체 목록'},{id:'b',label:'완료',panel:'완료 목록'}]}/>
 <Select label="부서"><option>개발</option></Select>
 <DataTable caption="목록" rows={[1]} rowKey={String} sort={sort} onSort={order} columns={[{id:'n',label:'금액',cell:String,sortable:true,numeric:true}]}/>
 <Toast items={items} duration={0} onDismiss={()=>set([])}/><Skeleton/>
 </Stack></Container>
 }
 createRoot(document.querySelector('main')).render(<Sample/>);
 `
    }
  }).outputFiles[0].text;
  await page.setContent(
    '<!doctype html><html lang="ko"><head><title>UI</title></head><body data-iknow-base style="background:var(--iknow-bg)"><main></main></body></html>'
  );
  for (const file of ['styles', 'base', 'components']) await page.addStyleTag({ path: 'packages/ui/' + file + '.css' });
  await page.addScriptTag({ content: fixture });
  const button = (name) => page.getByRole('button', { name, exact: true });
  const dialog = page.getByRole('dialog');
  await button('삭제').press('Enter');
  await expect(dialog).toBeVisible();
  for (let i = 0; i < 4; i++) {
    await page.keyboard.press('Tab');
    expect(
      await dialog.evaluate((el) => el.contains(document.activeElement) || document.activeElement === document.body)
    ).toBeTruthy();
  }
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(button('삭제')).toBeFocused();
  await button('보기').press('Enter');
  await expect(dialog).toHaveAccessibleName('상세');
  await dialog.getByRole('button').click();
  await expect(button('보기')).toBeFocused();
  await page.getByRole('tab').first().press('ArrowRight');
  await expect(page.getByRole('tab').last()).toHaveAttribute('aria-selected', 'true');
  await page.getByRole('columnheader').getByRole('button').click();
  await expect(page.getByRole('columnheader')).toHaveAttribute('aria-sort', 'ascending');
  await expect(page.getByRole('status').filter({ hasText: '저장됨' })).toBeVisible();
  await button('저장됨 닫기').click();
  await expect(page.getByText('저장됨')).toHaveCount(0);
  for (const colorScheme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect(
      (await new AxeBuilder({ page }).analyze()).violations.flatMap((v) =>
        v.nodes.map((n) => [v.id, n.target, n.failureSummary])
      )
    ).toEqual([]);
  }
  await page.emulateMedia({ forcedColors: 'active' });
  expect(
    await page
      .locator('[role=tab],select,.iknow-ui-button')
      .evaluateAll((els) =>
        els.filter((e) => e.getClientRects().length).every((e) => e.getBoundingClientRect().height >= 44)
      )
  ).toBeTruthy();
});
