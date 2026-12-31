'use client';
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { Button } from './index.js';
export interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}
function Modal({ open, onClose, title, children, drawer = false }: DialogProps & { drawer?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog || !open) return;
    const previous = document.activeElement;
    dialog.showModal();
    return () => {
      dialog.close();
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus();
    };
  }, [open]);
  return (
    <dialog
      ref={ref}
      aria-modal="true"
      aria-labelledby={id}
      className={drawer ? 'iknow-dialog iknow-drawer' : 'iknow-dialog'}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <h2 id={id}>{title}</h2>
      <Button onClick={onClose}>닫기</Button>
      {children}
    </dialog>
  );
}
export function Dialog(props: DialogProps) {
  return <Modal {...props} />;
}
export function Drawer(props: DialogProps) {
  return <Modal {...props} drawer />;
}
export function ConfirmDialog({
  target,
  action,
  onConfirm,
  critical = false,
  ...props
}: Omit<DialogProps, 'title' | 'children'> & {
  target: string;
  action: string;
  onConfirm: () => void;
  critical?: boolean;
}) {
  return (
    <Dialog {...props} title={target + ' ' + action + ' 확인'}>
      <p>
        {target} 대상에 대해 {action} 작업을 진행할까요?
      </p>
      <Button
        data-critical={critical}
        onClick={() => {
          onConfirm();
          props.onClose();
        }}
      >
        {action}
      </Button>
    </Dialog>
  );
}
