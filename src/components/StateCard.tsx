import type { ReactNode } from 'react';
import { StarIcon } from './icons';

export function Loader({ label = 'Lighting the tree…' }: { label?: string }) {
  return (
    <div className="loader" role="status" aria-live="polite">
      <div className="loader__inner">
        <StarIcon className="loader__star" />
        <span className="eyebrow">{label}</span>
      </div>
    </div>
  );
}

export function StateCard({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="state-card" role="alert">
      <div className="state-card__inner">
        <StarIcon className="loader__star" style={{ animation: 'none' }} />
        <h1>{title}</h1>
        {children && <p>{children}</p>}
        {action}
      </div>
    </div>
  );
}
