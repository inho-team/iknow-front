import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/browser',
  forbidOnly: Boolean(process.env.CI),
  workers: 1,
  timeout: 90_000,
  // Next serves the production bundles directly, including Turbopack's sectioned source maps.
  build: { external: ['**/.next/**'] },
  use: { browserName: 'chromium', trace: 'retain-on-failure' },
  projects: [
    { name: 'performance', testMatch: '**/performance.spec.mjs' },
    { name: 'recovery', testMatch: '**/error.spec.mjs' },
    ...[
      { name: 'desktop', use: { viewport: { width: 1280, height: 720 } } },
      { name: 'firefox', use: { browserName: 'firefox', viewport: { width: 1280, height: 720 } } },
      { name: 'webkit', use: { browserName: 'webkit', viewport: { width: 390, height: 844 } } },
      { name: 'narrow', use: { viewport: { width: 320, height: 640 } } }
    ].flatMap((project) => [
      // Next's production request handler can only be initialized once per worker.
      { ...project, testIgnore: ['**/account.spec.mjs', '**/error.spec.mjs', '**/performance.spec.mjs'] },
      { ...project, name: project.name + '-account', testMatch: '**/account.spec.mjs' }
    ])
  ]
});
