import { useEffect, useState, type ReactNode } from 'react';
import { Button, EmptyState, ErrorState } from './index.js';
import { Drawer } from './dialog.js';
import { Skeleton } from './skeleton.js';
function useCompact() {
  const [compact, set] = useState(false);
  useEffect(() => {
    const m = matchMedia('(width < 64rem)');
    const sync = () => set(m.matches);
    sync();
    m.addEventListener('change', sync);
    return () => m.removeEventListener('change', sync);
  }, []);
  return compact;
}
export function MasterDetail({
  list,
  detail,
  title
}: {
  list: ReactNode;
  detail: (id: string) => ReactNode;
  title: string;
}) {
  const [id, set] = useState<string | null>(null);
  const compact = useCompact();
  useEffect(() => {
    const sync = () => set(new URL(location.href).searchParams.get('selected'));
    sync();
    window.addEventListener('popstate', sync);
    return () => window.removeEventListener('popstate', sync);
  }, []);
  function close() {
    const url = new URL(location.href);
    url.searchParams.delete('selected');
    history.replaceState(null, '', url);
    set(null);
  }
  return (
    <div className="iknow-master">
      {list}
      {id &&
        (compact ? (
          <Drawer open onClose={close} title={title}>
            {detail(id)}
          </Drawer>
        ) : (
          <section aria-label={title}>{detail(id)}</section>
        ))}
    </div>
  );
}
export function ActivityPanel({
  title,
  state = 'ready',
  children,
  onRetry
}: {
  title: string;
  state?: 'ready' | 'loading' | 'error' | 'empty';
  children: ReactNode;
  onRetry?: () => void;
}) {
  const [open, set] = useState(false);
  const compact = useCompact();
  const content =
    state === 'loading' ? (
      <Skeleton />
    ) : state === 'empty' ? (
      <EmptyState title="활동 없음" description="기록이 없습니다." />
    ) : state === 'error' ? (
      <ErrorState retry={onRetry}>기록을 읽지 못했습니다.</ErrorState>
    ) : (
      children
    );
  return compact ? (
    <>
      <Button onClick={() => set(true)}>{title}</Button>
      <Drawer title={title} open={open} onClose={() => set(false)}>
        {content}
      </Drawer>
    </>
  ) : (
    <aside aria-label={title}>{content}</aside>
  );
}
