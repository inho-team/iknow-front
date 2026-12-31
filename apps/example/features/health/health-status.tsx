'use client';

import { HealthSchema, type Health } from '@inho-team/iknow-front/contracts';
import { BffError, readBffResult, type AsyncState, settled } from '@inho-team/iknow-front/browser';
import { Button, StatusIndicator, type StatusTone } from '@inho-team/iknow-ui';
import { useRef, useState } from 'react';

const statusCopy = {
  neutral: { label: '확인 중', description: 'API의 응답을 기다리고 있습니다.' },
  positive: { label: '정상', description: 'API 상태가 정상입니다.' },
  critical: { label: '확인 실패', description: 'API의 정상 상태를 확인할 수 없습니다.' }
};

function StatusMessage({ tone, reason, time }: { tone: StatusTone; reason?: string; time?: string }) {
  const { label, description } = statusCopy[tone];
  return (
    <div className="health-message" role="status" aria-atomic="true">
      <StatusIndicator tone={tone}>{label}</StatusIndicator>
      <p>
        {description} {tone === 'critical' && reason}
      </p>
      {time && <p className="iknow-numeric">마지막 확인 {time}</p>}
    </div>
  );
}

export function HealthStatusFallback() {
  return (
    <div className="health-check">
      <StatusMessage tone="neutral" />
      <Button className="health-refresh-button" disabled>
        다시 확인
      </Button>
    </div>
  );
}

export function HealthStatus({ initialOnline }: { initialOnline: boolean }) {
  const [state, setState] = useState<AsyncState<Health>>({ status: 'success', data: { online: initialOnline } });
  const checking = state.status === 'loading';
  const online = state.status === 'success' && state.data.online;
  const code = state.status === 'error' ? state.error.code : undefined;
  const reason =
    code === 'BFF_TIMEOUT'
      ? '응답 시간이 초과됐습니다.'
      : code === 'BFF_NETWORK'
        ? '네트워크 연결을 확인해 주세요.'
        : '서버가 준비되지 않았습니다.';
  const [time, setTime] = useState('');
  const requestInFlight = useRef(false);

  async function refresh() {
    if (requestInFlight.current) return;
    requestInFlight.current = true;
    setState({ status: 'loading' });
    try {
      const result = await readBffResult('/api/v1/health', (body) => {
        const parsed = HealthSchema.safeParse(body);
        if (!parsed.success) throw new BffError('BFF_JSON', 'Invalid health response.');
        return parsed.data;
      });
      setState(settled(result));
    } finally {
      requestInFlight.current = false;
      setTime(new Date().toLocaleTimeString('ko-KR'));
    }
  }

  return (
    <div className="health-check">
      <StatusMessage reason={reason} time={time} tone={checking ? 'neutral' : online ? 'positive' : 'critical'} />
      <Button className="health-refresh-button" aria-disabled={checking} onClick={() => void refresh()}>
        다시 확인
      </Button>
    </div>
  );
}
