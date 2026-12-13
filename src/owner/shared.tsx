import { useRef, useState } from 'react';
import { useDialog } from '../hooks/useDialog';
import { fail, type ConfirmState } from './helpers';

export function Stat({ value, label }: { value: number; label: string }) {
  return (
    <div className="stat">
      <div className="stat__value">{value}</div>
      <div className="stat__label">{label}</div>
    </div>
  );
}

export function ConfirmDialog({ state, onClose }: { state: ConfirmState; onClose(): void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);
  useDialog(ref, onClose);
  return (
    <div className="confirm" onClick={(e) => e.target === e.currentTarget && !busy && onClose()}>
      <div ref={ref} className="confirm__card" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title">
        <h3 id="confirm-title">{state.title}</h3>
        <div style={{ color: 'var(--text-muted)', fontSize: 14.5, lineHeight: 1.5 }}>{state.body}</div>
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn btn--ghost btn--small" onClick={onClose} disabled={busy} data-autofocus>
            Cancel
          </button>
          <button
            type="button"
            className={`btn btn--small ${state.danger ? 'btn--burgundy' : 'btn--primary'}`}
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await state.run();
                onClose();
              } catch (error) {
                fail(error);
                setBusy(false);
              }
            }}
          >
            {busy ? 'Working…' : state.action}
          </button>
        </div>
      </div>
    </div>
  );
}
