import type { ReactNode } from 'react';
import type { Role, SourceRef, VerificationStatus } from '../types/content';
import { roleLabel, sourceTypeLabel, verificationLabel } from '../lib/labels';

// English terms, units and codes inside Hebrew text are isolated left-to-right.
export function Ltr({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <span dir="ltr" className={`inline-block ${className}`}>
      {children}
    </span>
  );
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-xl bg-card border border-line p-4 ${className}`}>{children}</div>;
}

export function RoleTag({ role }: { role: Role }) {
  const tone = role === 'operator' ? 'bg-card-2 text-ink' : 'bg-warn/15 text-warn border border-warn/40';
  return <span className={`inline-block rounded-md px-2 py-0.5 text-sm font-semibold ${tone}`}>{roleLabel[role]}</span>;
}

export function VerificationTag({ status }: { status: VerificationStatus }) {
  if (status === 'verified') return null;
  return (
    <span className="inline-block rounded-md border border-line px-2 py-0.5 text-xs text-quiet">{verificationLabel[status]}</span>
  );
}

export function SourceDrawer({ source, docTitle }: { source: SourceRef; docTitle?: string }) {
  return (
    <details className="mt-3 rounded-lg border border-line bg-bg/40">
      <summary className="cursor-pointer select-none px-3 py-2 text-sm text-quiet">מקור</summary>
      <dl className="space-y-1 px-3 pb-3 text-sm">
        <div className="row-iso flex gap-2">
          <dt className="text-quiet">מסמך:</dt>
          <dd>{docTitle ? <Ltr>{docTitle}</Ltr> : '—'}</dd>
        </div>
        <div className="row-iso flex gap-2">
          <dt className="text-quiet">עמודים:</dt>
          <dd>
            <Ltr>{source.pages}</Ltr>
          </dd>
        </div>
        <div className="row-iso flex gap-2">
          <dt className="text-quiet">סוג מקור:</dt>
          <dd>{sourceTypeLabel[source.sourceType]}</dd>
        </div>
        <div className="row-iso flex gap-2">
          <dt className="text-quiet">אימות:</dt>
          <dd>{verificationLabel[source.verification]}</dd>
        </div>
        {source.contradictionNote && (
          <div className="row-iso mt-2 rounded-md border border-warn/40 bg-warn/10 p-2 text-warn">
            סתירה בספר: {source.contradictionNote}
          </div>
        )}
      </dl>
    </details>
  );
}

export function Banner({ tone, children }: { tone: 'info' | 'warn'; children: ReactNode }) {
  const cls = tone === 'warn' ? 'bg-warn/15 text-warn border-warn/40' : 'bg-accent/15 text-ink border-accent/40';
  return <div className={`row-iso border-b px-4 py-2 text-sm ${cls}`}>{children}</div>;
}

export function PrimaryButton({
  children,
  onClick,
  disabled,
  tone = 'accent',
}: {
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  tone?: 'accent' | 'plain' | 'ok';
}) {
  const cls =
    tone === 'accent'
      ? 'bg-accent text-white'
      : tone === 'ok'
        ? 'bg-ok/90 text-bg'
        : 'bg-card-2 text-ink border border-line';
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`min-h-14 w-full rounded-xl px-4 text-lg font-semibold transition-opacity disabled:opacity-40 ${cls}`}
    >
      {children}
    </button>
  );
}

export function BackIcon() {
  // In RTL the "back" arrow points right
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
      <path d="M9 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function MicIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <rect x="9" y="3" width="6" height="12" rx="3" />
      <path d="M5 11a7 7 0 0014 0M12 18v3" strokeLinecap="round" />
    </svg>
  );
}

export function CameraIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M4 8h3l2-3h6l2 3h3v11H4z" strokeLinejoin="round" />
      <circle cx="12" cy="13" r="3.5" />
    </svg>
  );
}
