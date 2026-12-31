'use client';

import '@inho-team/iknow-ui/styles.css';
import { Button } from '@inho-team/iknow-ui';

// Replaces the root layout, so it renders its own document.
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="ko">
      <body style={{ margin: 0, padding: '3rem 1rem', fontFamily: 'var(--iknow-font)', color: 'var(--iknow-ink)' }}>
        <title>오류 | iKnow</title>
        <main style={{ maxInlineSize: '42rem', marginInline: 'auto' }}>
          <h1>서비스를 표시하지 못했습니다</h1>
          <p>잠시 후 다시 시도해 주세요.</p>
          <Button onClick={() => retry()}>다시 시도</Button>
        </main>
      </body>
    </html>
  );
}
