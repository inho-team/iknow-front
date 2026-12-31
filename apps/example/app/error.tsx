'use client';

import { Button, Panel } from '@inho-team/iknow-ui';
import { useEffect, useRef } from 'react';

export default function RouteError({ error, retry }: { error: unknown; retry: () => void }) {
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    heading.current?.focus();
    // Production builds hide server messages; the digest matches the server log entry.
    const digest = error instanceof Error && 'digest' in error ? String(error.digest) : undefined;
    console.error('[ROUTE_ERROR] The page failed to render.', digest ? `digest=${digest}` : '');
  }, [error]);

  return (
    <main className="status-page">
      <Panel className="health-panel" aria-labelledby="route-error-heading">
        <h1 id="route-error-heading" ref={heading} tabIndex={-1} className="route-error__title">
          화면을 표시하지 못했습니다
        </h1>
        <p className="status-page__description">
          잠시 후 다시 시도해 주세요. 문제가 계속되면 관리자에게 문의해 주세요.
        </p>
        <Button onClick={() => retry()}>다시 시도</Button>
      </Panel>
    </main>
  );
}
