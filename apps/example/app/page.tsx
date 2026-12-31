import { Panel } from '@inho-team/iknow-ui';
import { Suspense } from 'react';
import { HealthStatus, HealthStatusFallback } from '../features/health/health-status';
import { getServiceHealth } from '../features/health/server';

export const dynamic = 'force-dynamic';

async function BackendStatus() {
  const { online } = await getServiceHealth();
  return <HealthStatus initialOnline={online} />;
}

export default function Page() {
  return (
    <>
      <header className="site-header">
        <div className="site-header__inner">iKnow</div>
      </header>
      <main className="status-page">
        <h1>서비스 상태</h1>
        <p className="status-page__description">백엔드가 요청을 처리할 수 있는지 확인합니다.</p>
        <Panel className="health-panel" aria-labelledby="backend-heading">
          <h2 id="backend-heading">백엔드 API</h2>
          <Suspense fallback={<HealthStatusFallback />}>
            <BackendStatus />
          </Suspense>
        </Panel>
      </main>
    </>
  );
}
