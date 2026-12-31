'use client';
import { useState, useEffect, type ReactNode } from 'react';
import { Links, type NavItem, type ShellProps } from './app-shell.js';
import { Button, ErrorState } from './index.js';
import { ConfirmDialog, Drawer } from './dialog.js';
export { ActivityPanel, MasterDetail } from './activity.js';
export type NavGroup = { label: string; items: NavItem[] };
export function can(permissions: readonly string[], permission?: string) {
  return !permission || permissions.includes(permission);
}
export function filterAdminNav(groups: NavGroup[], permissions: readonly string[]) {
  return groups
    .map((g) => ({ ...g, items: g.items.filter((i) => can(permissions, i.permission)) }))
    .filter((g) => g.items.length > 0);
}
type AdminProps = Omit<ShellProps, 'nav' | 'mobileNav'> & {
  groups: NavGroup[];
  permissions: readonly string[];
  commandTrigger?: ReactNode;
  aside?: ReactNode;
  asideOpen?: boolean;
  asideLabel?: string;
  sidebarCollapsed?: boolean;
  sidebarStorageKey?: string;
};
function Navigation({
  groups,
  permissions,
  activeKey,
  renderLink
}: {
  groups: NavGroup[];
  permissions: readonly string[];
  activeKey: string;
  renderLink?: ShellProps['renderLink'];
}) {
  return filterAdminNav(groups, permissions).map((g) => (
    <nav aria-label={g.label} className="iknow-links" key={g.label}>
      {g.items.map((i) => (
        <span key={i.key}>
          {renderLink ? (
            renderLink(i, i.key === activeKey)
          ) : (
            <a href={i.href} aria-label={i.label} aria-current={i.key === activeKey ? 'page' : undefined}>
              <span aria-hidden>{i.icon ?? '◆'}</span>
              <span className="iknow-side-label">{i.label}</span>
            </a>
          )}
        </span>
      ))}
    </nav>
  ));
}
export function AdminShell({
  sidebarStorageKey = 'iknow-sidebar',
  contentWidth = 'wide',
  mainId = 'iknow-main',
  ...p
}: AdminProps) {
  const { collapsed, open, show, toggle } = useSidebar(sidebarStorageKey, p.sidebarCollapsed ?? false);
  return (
    <div className="iknow-shell">
      <a href={'#' + mainId} className="iknow-skip-link">
        {p.skipLinkLabel ?? '본문 바로가기'}
      </a>
      <header className="iknow-head">
        <div>{p.brand}</div>
        <span className="iknow-wide-only">
          <Button aria-expanded={!collapsed} onClick={toggle}>
            {collapsed ? '펼치기' : '접기'}
          </Button>
        </span>
        <span className="iknow-tablet">
          <Button aria-expanded={open} onClick={() => show(true)}>
            메뉴
          </Button>
        </span>
        {p.commandTrigger}
        {p.headerActions}
      </header>
      <Drawer open={open} onClose={() => show(false)} title="메뉴">
        <Navigation {...p} />
      </Drawer>
      <div className="iknow-admin" data-collapsed={collapsed}>
        <div className="iknow-desktop">
          <Navigation {...p} />
        </div>
        <main
          id={mainId}
          tabIndex={-1}
          className="iknow-body"
          style={{ maxWidth: 'var(--iknow-content-' + contentWidth + ')' }}
        >
          {p.breadcrumb && (
            <nav aria-label="현재 위치">
              <Links items={p.breadcrumb} active={p.activeKey} />
            </nav>
          )}
          {p.children}
          {p.asideOpen && <aside aria-label={p.asideLabel}>{p.aside}</aside>}
        </main>
      </div>
      {p.footer}
    </div>
  );
}
export function AdminToolbar({
  search,
  filters,
  actions
}: {
  search?: ReactNode;
  filters?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="iknow-toolbar">
      {search}
      {filters}
      {actions}
    </div>
  );
}
export function BulkActionBar({
  count,
  action,
  onConfirm,
  failures = []
}: {
  count: number;
  action: string;
  onConfirm: () => void;
  failures?: string[];
}) {
  const [open, set] = useState(false);
  return (
    <div>
      <span role="status">{count}개 선택</span>
      <Button disabled={!count} onClick={() => set(true)}>
        {action}
      </Button>
      <ConfirmDialog
        open={open}
        onClose={() => set(false)}
        target={'선택한 ' + count + '건'}
        action={action}
        onConfirm={onConfirm}
      />
      {failures.length > 0 && <ErrorState>처리 실패 {failures.join(', ')}</ErrorState>}
    </div>
  );
}
export function PermissionMatrix({ roles, permissions }: { roles: Record<string, string[]>; permissions: string[] }) {
  return (
    <div className="iknow-scroll">
      <table>
        <caption>역할별 권한</caption>
        <thead>
          <tr>
            <th scope="col">역할</th>
            {permissions.map((k) => (
              <th key={k} scope="col">
                {k}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Object.entries(roles).map(([role, grants]) => (
            <tr key={role}>
              <th scope="row">{role}</th>
              {permissions.map((k) => (
                <td key={k}>{can(grants, k) ? '허용' : '제한'}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
function useSidebar(sidebarStorageKey: string, initial: boolean) {
  const [collapsed, set] = useState(initial);
  const [open, show] = useState(false);
  useEffect(() => {
    try {
      const stored = localStorage.getItem(sidebarStorageKey);
      if (stored !== null) {
        const frame = requestAnimationFrame(() => set(stored === 'true'));
        return () => cancelAnimationFrame(frame);
      }
    } catch {
      return;
    }
  }, [sidebarStorageKey]);
  function toggle() {
    set(!collapsed);
    try {
      localStorage.setItem(sidebarStorageKey, String(!collapsed));
    } catch {
      return;
    }
  }
  return { collapsed, open, show, toggle };
}
