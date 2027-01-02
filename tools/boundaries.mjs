import { readFileSync } from 'node:fs';
import { isBuiltin } from 'node:module';
import { cruise } from 'dependency-cruiser';
import ts from 'typescript';
import { enforce } from './budget.mjs';
import config from '../.dependency-cruiser.cjs';

const { output } = await cruise(['apps/example', 'packages/core/src', 'packages/ui/src'], {
  ...config.options,
  validate: true,
  ruleSet: { forbidden: config.forbidden },
  outputType: 'json'
});
const { modules, summary } = JSON.parse(output);
const violations = new Set(summary.violations.map((v) => v.rule.name + ': ' + v.from + ' -> ' + v.to));
const graph = new Map(modules.map((m) => [m.source, m.dependencies]));

function visit(file, seen) {
  if (seen.has(file)) return;
  seen.add(file);
  for (const edge of graph.get(file) ?? []) {
    if (edge.dependencyTypes.includes('type-only')) continue;
    const name = edge.module;
    if (
      isBuiltin(name) ||
      ['server-only', 'next/headers', '@inho-team/iknow-front'].includes(name) ||
      /\/features\/[^/]+\/server[^/]*$/.test(edge.resolved)
    ) {
      violations.add(
        'client-server: ' + file + ' -> ' + (isBuiltin(name) && !name.startsWith('node:') ? 'node:' + name : name)
      );
    }
    visit(edge.resolved, seen);
  }
}

const seen = new Set();
const clients = [];
for (const file of graph.keys()) {
  if (!/^(apps\/example\/|packages\/[^/]+\/src\/)/.test(file) || !/\.[cm]?[jt]sx?$/.test(file)) continue;
  const source = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest);
  for (const statement of source.statements) {
    if (!ts.isExpressionStatement(statement) || !ts.isStringLiteral(statement.expression)) break;
    if (statement.expression.text === 'use client') {
      clients.push({ file, lines: source.getLineStarts().length });
      visit(file, seen);
      break;
    }
  }
}
for (const violation of violations) console.error(violation);
if (violations.size) process.exitCode = 1;

const allowed = new Set([
  'apps/example/app/examples/approvals/[[...id]]/error.tsx',
  'apps/example/features/approvals/workspace.tsx',
  'packages/ui/src/app-shell.tsx',
  'packages/ui/src/admin-shell.tsx',
  'packages/ui/src/charts.tsx',
  'packages/ui/src/dashboard.tsx',
  'apps/example/app/account/account.tsx',
  'apps/example/app/error.tsx',
  'apps/example/app/global-error.tsx',
  'apps/example/features/health/health-status.tsx',
  'packages/ui/src/dialog.tsx',
  'packages/ui/src/table.tsx',
  'packages/ui/src/tabs.tsx',
  'packages/ui/src/toast.tsx'
]);
const metrics = {
  clients: clients.length,
  lines: clients.reduce((total, file) => total + file.lines, 0),
  modules: seen.size
};
console.table(clients);
console.log('Client graph', JSON.stringify(metrics));
for (const { file } of clients) {
  if (!allowed.has(file)) throw new Error('Unapproved client entry: ' + file);
}
const app = clients.filter(
  ({ file }) =>
    file.startsWith('apps/') &&
    !file.startsWith('apps/example/features/approvals/') &&
    !file.startsWith('apps/example/app/examples/approvals/')
);
const dependencies = new Set();
for (const { file } of app) visit(file, dependencies);
enforce(
  { clients: app.length, lines: app.reduce((sum, item) => sum + item.lines, 0), modules: dependencies.size },
  { clients: 4, lines: 335, modules: 13 }
);
enforce(metrics, { clients: 14, lines: 1730, modules: 50 });
