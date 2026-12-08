import type { ReactNode } from 'react';
import type { BridgeGroup, Disclaimer } from '../api/types';
import type { Async } from '../lib/portal-context';
import { usePortal } from '../lib/portal-context';
import type { Reason } from '../lib/scope';

/** Plain status chip with colour dot and unconfirmed-match flag when held. */
export function StatusChip({
  group,
  label,
  held,
  pill,
}: {
  group: BridgeGroup;
  label: string;
  held?: boolean;
  pill?: boolean;
}) {
  return (
    <span className={pill ? 'status-pill' : 'status'}>
      <span className={`status-dot g-${group}`} aria-hidden="true" />
      <span>{label}</span>
      {held && (
        <span
          className="tag tag-warn"
          title="Matched on a similar title rather than an exact word-for-word match."
        >
          unconfirmed match
        </span>
      )}
    </span>
  );
}

export function ReasonTags({ reasons }: { reasons: Reason[] }) {
  return (
    <span className="reasons">
      {reasons.map((r) => (
        <span
          key={r.kind + r.label}
          className={`tag ${r.kind === 'office' ? 'tag-office' : 'tag-place'}`}
          title={
            r.kind === 'office'
              ? `Listed under ${r.label}`
              : `The official project title specifically names ${r.label}`
          }
        >
          {r.kind === 'office' ? 'DPWH office' : `Names "${r.label}"`}
        </span>
      ))}
    </span>
  );
}

/** The API's disclaimers, verbatim: printed from the response, so the wording cannot drift. */
export function Disclaimers({ items, compact }: { items: Disclaimer[]; compact?: boolean }) {
  if (!items.length) return null;
  return (
    <aside className={`disclaimers${compact ? ' compact' : ''}`} aria-label="Official data notices">
      {items.map((d) => (
        <p key={d.id}>
          <strong>{d.title}</strong> {d.body}{' '}
          <a href={d.restrictions_url ?? d.url} target="_blank" rel="noopener">
            Read more ↗
          </a>
        </p>
      ))}
    </aside>
  );
}

/** Render `ready`, or a loading line, or the error with a retry. */
export function Await<T>({
  state,
  children,
  what,
}: {
  state: Async<T>;
  children: (value: T) => ReactNode;
  what: string;
}) {
  const { retry } = usePortal();
  if (state.status === 'ready') return <>{children(state.value)}</>;
  if (state.status === 'loading') {
    return (
      <div className="state" role="status">
        <span className="spinner" aria-hidden="true" /> Loading {what}…
      </div>
    );
  }
  return (
    <div className="state state-error" role="alert">
      <p>
        <strong>Could not load {what}.</strong> {state.error.message}
      </p>
      <button type="button" className="button button-primary" onClick={retry}>
        Try again
      </button>
    </div>
  );
}

export function External({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener">
      {children} <span aria-hidden="true">↗</span>
    </a>
  );
}
