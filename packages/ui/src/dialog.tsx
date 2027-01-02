'use client';
import { useEffect, useId, useRef, type MouseEvent, type ReactNode } from 'react';
import { Button, type ButtonSize } from './index.js';
export interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  layout?: 'panel';
  footer?: ReactNode;
  closeLabel?: string;
  closeDisabled?: boolean;
  closeOnBackdrop?: boolean;
  restoreFocus?: () => HTMLElement | null | undefined;
  className?: string;
}
type ModalProps = DialogProps & { drawer?: boolean; confirm?: boolean; simple?: boolean; describedBy?: string };
function outside(event: MouseEvent<HTMLDialogElement>) {
  const box = event.currentTarget.getBoundingClientRect();
  const { clientX: x, clientY: y } = event;
  return event.target === event.currentTarget && (x < box.left || x > box.right || y < box.top || y > box.bottom);
}
function useModal(open: boolean, restoreFocus: DialogProps['restoreFocus']) {
  const ref = useRef<HTMLDialogElement>(null);
  const restore = useRef(restoreFocus);
  useEffect(() => {
    restore.current = restoreFocus;
  }, [restoreFocus]);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog || !open) return;
    const previous = document.activeElement;
    dialog.showModal();
    dialog.querySelector<HTMLElement>('[data-initial-focus]')?.focus();
    return () => {
      dialog.close();
      const target = restore.current?.() ?? previous;
      if (target instanceof HTMLElement && target.isConnected) target.focus();
    };
  }, [open]);
  return ref;
}
const closeIcon = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <path d="M18 6 6 18M6 6l12 12" />
  </svg>
);
function Modal({ open, onClose, title, children, layout, footer, closeLabel = '닫기', ...options }: ModalProps) {
  const { closeDisabled, closeOnBackdrop, restoreFocus, className, drawer, confirm, simple, describedBy } = options;
  const ref = useModal(open, restoreFocus);
  const pressed = useRef(false);
  const id = useId();
  const close = () => {
    if (!closeDisabled) onClose();
  };
  return (
    <dialog
      ref={ref}
      aria-modal="true"
      aria-labelledby={id}
      aria-describedby={describedBy}
      data-layout={layout}
      data-simple={simple ? '' : undefined}
      className={['iknow-dialog', drawer && 'iknow-drawer', className].filter(Boolean).join(' ')}
      onKeyDown={(event) => {
        // Chromium closes on a second Escape even if cancel was prevented.
        if (closeDisabled && event.key === 'Escape') event.preventDefault();
      }}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      onMouseDown={(event) => {
        pressed.current = outside(event);
      }}
      onClick={(event) => {
        if (closeOnBackdrop && pressed.current && outside(event)) close();
      }}
    >
      {layout ? (
        <>
          <header>
            <h2 id={id} tabIndex={-1} data-initial-focus={confirm ? undefined : ''}>
              {title}
            </h2>
            {!confirm && (
              <Button variant="ghost" size="icon" aria-label={closeLabel} aria-disabled={closeDisabled} onClick={close}>
                {closeIcon}
              </Button>
            )}
          </header>
          <div className="iknow-dialog-body">{children}</div>
          {footer && <footer>{footer}</footer>}
        </>
      ) : (
        <>
          <h2 id={id}>{title}</h2>
          <Button aria-disabled={closeDisabled} onClick={close}>
            {closeLabel}
          </Button>
          {children}
          {footer}
        </>
      )}
    </dialog>
  );
}
export function Dialog(props: DialogProps) {
  return <Modal {...props} />;
}
export function Drawer(props: DialogProps) {
  return <Modal {...props} drawer />;
}
export type ConfirmDialogProps = Omit<DialogProps, 'title' | 'children' | 'footer' | 'closeLabel' | 'layout'> & {
  layout?: 'panel' | 'simple';
  buttonSize?: Exclude<ButtonSize, 'icon'>;
  buttonClassName?: string;
  action: string;
  onConfirm: () => void;
  critical?: boolean;
  description?: ReactNode;
  cancelLabel?: string;
  closeOnConfirm?: boolean;
} & ({ target: string; title?: string } | { target?: undefined; title: string });
type ConfirmPanelProps = Omit<DialogProps, 'footer'> & { simple: boolean } & Pick<
    ConfirmDialogProps,
    'action' | 'critical' | 'cancelLabel' | 'buttonSize' | 'buttonClassName'
  >;
function ConfirmPanel({
  action,
  critical,
  cancelLabel = '취소',
  buttonSize,
  buttonClassName,
  children,
  onConfirm,
  ...props
}: ConfirmPanelProps & { onConfirm: () => void }) {
  const id = useId();
  const initial = { 'data-initial-focus': '' };
  const look = { size: buttonSize, className: buttonClassName };
  const cancel = () => {
    if (!props.closeDisabled) props.onClose();
  };
  const footer = (
    <>
      <Button
        {...look}
        variant="neutral"
        aria-disabled={props.closeDisabled}
        onClick={cancel}
        {...(critical && initial)}
      >
        {cancelLabel}
      </Button>
      <Button {...look} variant={critical ? 'critical' : 'primary'} onClick={onConfirm} {...(!critical && initial)}>
        {action}
      </Button>
    </>
  );
  return (
    <Modal {...props} footer={footer} confirm describedBy={children ? id : undefined}>
      {children && <div id={id}>{children}</div>}
    </Modal>
  );
}
export function ConfirmDialog({
  target,
  action,
  onConfirm,
  critical = false,
  title = target + ' ' + action + ' 확인',
  description = target && `${target} 대상에 대해 ${action} 작업을 진행할까요?`,
  cancelLabel,
  closeOnConfirm = true,
  layout,
  buttonSize,
  buttonClassName,
  ...props
}: ConfirmDialogProps) {
  const confirm = () => {
    onConfirm();
    if (closeOnConfirm) props.onClose();
  };
  if (layout) {
    const look = { layout: 'panel', simple: layout === 'simple', buttonSize, buttonClassName } as const;
    return (
      <ConfirmPanel {...{ ...props, ...look, title, action, critical, cancelLabel }} onConfirm={confirm}>
        {description}
      </ConfirmPanel>
    );
  }
  return (
    <Modal {...props} title={title}>
      {description && <p>{description}</p>}
      <Button data-critical={critical} onClick={confirm}>
        {action}
      </Button>
    </Modal>
  );
}
