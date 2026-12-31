import base from './playwright.config.mjs';
export default {
  ...base,
  testDir: './tests/approvals',
  projects: base.projects
    .filter((p) => ['desktop', 'firefox', 'webkit', 'narrow'].includes(p.name))
    .map((p) => (p.name === 'desktop' ? p : { ...p, grepInvert: /chart performance medians/ }))
};
