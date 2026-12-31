import { useRef, useState, useEffect } from 'react';
import { api, offline, reason } from './client';
import { job } from './contract';
function useReport(org: string) {
  const token = useRef({ period: '', key: '' });
  const [result, set] = useState('');
  const [message, show] = useState('');
  const [busy, wait] = useState(false);
  const active = useRef(true);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);
  async function run(form: FormData) {
    const body = Object.fromEntries(form);
    const period = JSON.stringify(body);
    if (token.current.period !== period) token.current = { period, key: crypto.randomUUID() };
    set('');
    show('정산 중…');
    wait(true);
    try {
      const res = await api(org, 'settlement-reports', 'POST', body, token.current.key);
      if (!res.ok) {
        show(reason(res));
        return;
      }
      const path = 'settlement-reports/' + job.parse(await res.json()).id;
      for (let i = 0; i < 20; i++) {
        await new Promise((resolve) => setTimeout(resolve, Math.min(1000 * 2 ** i, 8000)));
        if (!active.current) return;
        const status = await api(org, path);
        if (!status.ok) {
          show(reason(status));
          return;
        }
        const state = job.parse(await status.json()).status;
        if (state === 'done') {
          set('/api/v1/approvals/' + path + '/result?org=' + org);
          show('준비 완료');
          return;
        }
        if (state === 'dead') break;
      }
      show('정산 상태를 다시 확인해 주세요.');
    } catch {
      show(offline);
    } finally {
      wait(false);
    }
  }
  return { run, busy, message, result };
}
export function Report({ org }: { org: string }) {
  const { run, busy, message, result } = useReport(org);
  return (
    <section id="report">
      <h2>정산 보고서</h2>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void run(new FormData(e.currentTarget));
        }}
      >
        <label>
          정산 시작
          <input required type="date" name="from" />
        </label>
        <label>
          정산 종료
          <input required type="date" name="to" />
        </label>
        <button disabled={busy}>정산 요청</button>
      </form>
      <p role="status">{message}</p>
      {result && (
        <a href={result} download>
          CSV 다운로드
        </a>
      )}
    </section>
  );
}
