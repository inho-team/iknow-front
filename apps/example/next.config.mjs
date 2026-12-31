import { standardWebHeaders } from '@inho-team/iknow-front/headers';

export default {
  env: { IKNOW_BUILD_APPROVALS: process.env.EXAMPLE_APPROVALS === '1' ? '1' : '0' },
  turbopack: {
    resolveAlias: {
      '@approval-view':
        process.env.EXAMPLE_APPROVALS === '1'
          ? './features/approvals/workspace.tsx'
          : './features/approvals/disabled.tsx'
    }
  },
  poweredByHeader: false,
  async headers() {
    return [{ source: '/:path*', headers: standardWebHeaders({ permissions: true }) }];
  }
};
