import type { ReactNode } from 'react';
import { Sheet } from './Sheet';

interface Props {
  open: boolean;
  title: string;
  children: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  busy?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}

export function ConfirmSheet({ open, title, children, confirmLabel, cancelLabel = 'Cancelar', busy, onConfirm, onClose }: Props) {
  return (
    <Sheet open={open} onClose={onClose} label={title}>
      <div className="stack-sm">
        <h2 className="h2">{title}</h2>
        <div className="subtext">{children}</div>
        <div className="grid-2" style={{ marginTop: 6 }}>
          <button type="button" className="btn btn-outline" onClick={onClose}>{cancelLabel}</button>
          <button type="button" className="btn btn-danger" disabled={busy} onClick={onConfirm}>{confirmLabel}</button>
        </div>
      </div>
    </Sheet>
  );
}
