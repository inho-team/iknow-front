const forbid = (name, from, to) => ({ name, severity: 'error', from, to });
const app = '^apps/example/';
const core = '^(packages/core/|@inho-team/iknow-front(?:/|$))';
const ui = '^(packages/ui/|@inho-team/iknow-ui(?:/|$))';

module.exports = {
  forbidden: [
    forbid('no-circular', {}, { circular: true }),
    forbid('features-may-not-import-app', { path: app + 'features/' }, { path: app + 'app/' }),
    forbid('shared-is-independent', { path: app + 'shared/' }, { path: app + '(app|features)/' }),
    forbid('packages-do-not-import-apps', { path: '^packages/' }, { path: '^apps/' }),
    forbid('ui-core-independent', { path: ui }, { path: core }),
    forbid('core-ui-independent', { path: core }, { path: ui }),
    forbid(
      'no-cross-feature',
      { path: app + 'features/([^/]+)/' },
      { path: app + 'features/', pathNot: app + 'features/$1/' }
    ),
    forbid(
      'server-root',
      { path: app + '(app|features|shared)/', pathNot: '/server\\.ts$' },
      { path: '^(@inho-team/iknow-front|packages/core/(src|dist)/index\\.[jt]s)$' }
    ),
    forbid('use-package-exports', { path: app }, { path: '^packages/[^/]+/src/' })
  ],
  options: {
    doNotFollow: { path: '(^|/)(node_modules|dist)/' },
    exclude: { path: '(^|/)(\\.next|build)/|\\.d\\.ts$' },
    tsPreCompilationDeps: true
  }
};
