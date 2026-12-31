'use client';
import { useState, useRef, type ReactNode } from 'react';
import { Button } from './index.js';
import { Drawer, ConfirmDialog } from './dialog.js';
export type NavItem = { key: string; href: string; label: string; icon?: ReactNode; permission?: string };
export type ShellProps = {
  brand: ReactNode;
  nav: NavItem[];
  activeKey: string;
  contentWidth?: 'narrow' | 'default' | 'wide';
  breadcrumb?: NavItem[];
  headerActions?: ReactNode;
  footer?: ReactNode;
  mobileNav?: 'auto' | 'bottom' | 'drawer';
  skipLinkLabel?: string;
  mainId?: string;
  renderLink?: (item: NavItem, current: boolean) => ReactNode;
  children: ReactNode;
};
export function Links({
  items,
  active,
  renderLink
}: {
  items: NavItem[];
  active: string;
  renderLink?: ShellProps['renderLink'];
}) {
  return items.map((item) => (
    <span key={item.key}>
      {renderLink ? (
        renderLink(item, item.key === active)
      ) : (
        <a href={item.href} aria-current={item.key === active ? 'page' : undefined}>
          {item.label}
        </a>
      )}
    </span>
  ));
}
export function AppShell({
  mainId = 'iknow-main',
  contentWidth = 'default',
  mobileNav = 'auto',
  ...props
}: ShellProps) {
  const [open, set] = useState(false);
  const links = <Links items={props.nav} active={props.activeKey} renderLink={props.renderLink} />;
  const bottom = mobileNav === 'bottom' || (mobileNav === 'auto' && props.nav.length <= 5);
  return (
    <div className="iknow-shell">
      <a className="iknow-skip-link" href={'#' + mainId}>
        {props.skipLinkLabel ?? '본문 바로가기'}
      </a>
      <header className="iknow-head">
        {props.brand}
        <nav aria-label="주 메뉴" className="iknow-links iknow-desktop">
          {links}
        </nav>
        {!bottom && (
          <span className="iknow-mobile">
            <Button onClick={() => set(true)}>메뉴</Button>
          </span>
        )}
        {props.headerActions}
      </header>
      {bottom ? (
        <nav aria-label="모바일 메뉴" className="iknow-mobile iknow-bottom">
          {links}
        </nav>
      ) : (
        <Drawer open={open} title="메뉴" onClose={() => set(false)}>
          {links}
        </Drawer>
      )}
      <main
        id={mainId}
        tabIndex={-1}
        className="iknow-body"
        style={{ maxWidth: 'var(--iknow-content-' + contentWidth + ')' }}
      >
        {props.breadcrumb && (
          <nav aria-label="현재 위치">
            <Links items={props.breadcrumb} active={props.activeKey} />
          </nav>
        )}
        {props.children}
      </main>
      {props.footer}
    </div>
  );
}
export function NotificationMenu({
  items,
  onReadAll,
  announcement
}: {
  items: { id: string; label: string; unread: boolean }[];
  onReadAll: () => void;
  announcement?: string;
}) {
  const [open, set] = useState(false);
  const count = items.filter((i) => i.unread).length;
  return (
    <>
      <Button aria-haspopup="dialog" aria-label={'알림 ' + count + '건 읽지 않음'} onClick={() => set(true)}>
        알림 {count}건
      </Button>
      <Drawer title="알림" open={open} onClose={() => set(false)}>
        {items.length === 0 ? '알림이 없습니다.' : <Button onClick={onReadAll}>모두 읽음</Button>}
        {items.map((i) => (
          <p key={i.id}>
            {i.unread ? (
              <strong>
                ● <span className="iknow-sr-only">읽지 않음</span>
                {i.label}
              </strong>
            ) : (
              i.label
            )}
          </p>
        ))}
      </Drawer>
      <span role="status">{announcement}</span>
    </>
  );
}
type Action = { label: string; onSelect: () => void; tone?: 'critical' | 'normal' };
export function AccountMenu({ label, items }: { label: string; items: Action[] }) {
  const [open, set] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const [pending, confirm] = useState<Action>();
  function close() {
    set(false);
    trigger.current?.focus();
  }
  return (
    <div className="iknow-menu">
      <button
        className="iknow-ui-button"
        ref={trigger}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => set(!open)}
      >
        {label}
      </button>
      {open && (
        <div role="menu" aria-label={label} onKeyDown={(event) => menuKey(event, close)}>
          {items.map((item, i) => (
            <Button
              key={item.label}
              role="menuitem"
              autoFocus={i === 0}
              onClick={() => {
                close();
                if (item.tone === 'critical') confirm(item);
                else item.onSelect();
              }}
            >
              {item.label}
            </Button>
          ))}
        </div>
      )}
      <ConfirmDialog
        target={label}
        action={pending?.label ?? '로그아웃'}
        critical
        open={!!pending}
        onClose={() => confirm(undefined)}
        onConfirm={() => pending?.onSelect()}
      />
    </div>
  );
}

function menuKey(e: import('react').KeyboardEvent<HTMLDivElement>, close: () => void) {
  if (e.key === 'Escape') close();
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    const all = Array.from(e.currentTarget.querySelectorAll('button'));
    all[
      (all.findIndex((b) => b === document.activeElement) + (e.key === 'ArrowDown' ? 1 : -1) + all.length) % all.length
    ].focus();
  }
}
