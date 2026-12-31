import { buildSync } from 'esbuild';
import { gzipSync } from 'node:zlib';
import assert from 'node:assert/strict';
import test from 'node:test';
import { toDonutData, buildChartTable } from '../packages/ui/dist/charts.js';
test('dashboard dependencies and chart gzip budgets', () => {
  for (const [name, cap] of Object.entries({
    index: 2000,
    dashboard: 15000,
    'app-shell': 15000,
    'admin-shell': 25000,
    LineChart: 130000,
    charts: 160000
  })) {
    const line = name === 'LineChart';
    const out = buildSync({
      stdin: {
        contents:
          'export ' + (line ? '{LineChart}' : '*') + ' from "./packages/ui/dist/' + (line ? 'charts' : name) + '.js"',
        resolveDir: process.cwd()
      },
      bundle: true,
      write: false,
      metafile: true,
      format: 'esm',
      minify: true,
      external: ['react', 'react-dom'],
      define: { 'process.env.NODE_ENV': '"production"' }
    });
    if (!line && name !== 'charts') assert.ok(!Object.keys(out.metafile.inputs).some((f) => f.includes('/recharts/')));
    const bytes = gzipSync(out.outputFiles[0].contents, { level: 9 }).length;
    console.log(name, bytes);
    assert.ok(bytes <= cap, name + ' ' + bytes);
  }
});
test('donut rounding and endpoint-preserving sampling', () => {
  const values = Array.from({ length: 222 }, (_, i) => i);
  const rows = buildChartTable(values.map(String), [{ label: 'series', values }]);
  assert.equal(rows.length, 200);
  assert.equal(rows[199].values[0], 221);
  const data = toDonutData(values.map((value) => ({ value, label: String(value) })));
  assert.equal(data.length, 5);
  assert.equal(data[4].label, '기타');
  assert.equal(
    data.reduce((s, p) => s + Math.round(p.percent * 10), 0),
    1000
  );
});

import {
  parseDateRange,
  dateRangeToSearchParams,
  resolveDateRangeBounds,
  isCanonicalDateRange
} from '../packages/ui/dist/range.js';
test('custom dates preserve filters, drop cursors and respect UTC and Seoul calendar days', () => {
  const q = new URLSearchParams('status=PAID&range=custom&from=2024-02-29&to=2024-03-01&cursor=abc');
  const v = parseDateRange(q);
  assert.equal(v.range, 'custom');
  assert.equal(dateRangeToSearchParams(v, q).toString(), 'status=PAID&range=custom&from=2024-02-29&to=2024-03-01');
  q.set('from', '2023-02-29');
  assert.equal(isCanonicalDateRange(q), false);
  q.set('from', '2025-02-28');
  assert.equal(parseDateRange(q).range, '30d');
  const now = new Date('2026-12-31T15:00:00Z');
  assert.deepEqual(resolveDateRangeBounds({ range: 'ytd' }, now), { from: '2027-01-01', to: '2027-01-01' });
  assert.deepEqual(resolveDateRangeBounds({ range: '7d' }, now, 'UTC'), { from: '2026-12-25', to: '2026-12-31' });
});
