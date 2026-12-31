import type { ReactNode } from 'react';
type LayoutProps = { children: ReactNode; gap?: 4 | 8 | 12 | 16 | 20 | 24 | 32 };
export function Stack({ children, gap = 16 }: LayoutProps) {
  return (
    <div className="iknow-stack" style={{ gap: 'var(--iknow-space-' + gap + ')' }}>
      {children}
    </div>
  );
}
export function Grid({ children, gap = 16 }: LayoutProps) {
  return (
    <div className="iknow-grid" style={{ gap: 'var(--iknow-space-' + gap + ')' }}>
      {children}
    </div>
  );
}
export function Container({ children, width = 'page' }: { children: ReactNode; width?: 'page' | 'panel' }) {
  return (
    <div className="iknow-container" style={{ maxInlineSize: 'var(--iknow-' + width + '-width)' }}>
      {children}
    </div>
  );
}
