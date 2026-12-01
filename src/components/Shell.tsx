import type { ReactNode } from 'react';
import { BackIcon, Banner } from './ui';
import { back } from '../lib/router';

export function Shell({
  title,
  showBack,
  online,
  isDemo,
  staleNote,
  children,
}: {
  title: ReactNode;
  showBack?: boolean;
  online: boolean;
  isDemo: boolean;
  staleNote?: string;
  children: ReactNode;
}) {
  return (
    <div className="mx-auto flex min-h-screen w-full max-w-2xl flex-col">
      <header className="sticky top-0 z-10 flex min-h-14 items-center gap-2 border-b border-line bg-bg/95 px-3 backdrop-blur">
        {showBack && (
          <button type="button" onClick={back} className="flex min-h-12 min-w-12 items-center justify-center rounded-lg text-ink" aria-label="חזרה">
            <BackIcon />
          </button>
        )}
        <h1 className="row-iso flex-1 truncate text-lg font-bold">{title}</h1>
      </header>
      {isDemo && <Banner tone="info">מצב הדגמה: התוכן לדוגמה בלבד ואינו מהספר. התוכן האמיתי ייטען מהשרת.</Banner>}
      {!online && <Banner tone="warn">אין רשת. כרטיסי התקלה והנהלים זמינים, הצ'אט לא.</Banner>}
      {staleNote && <Banner tone="warn">{staleNote}</Banner>}
      <main className="flex-1 px-4 py-4 pb-10">{children}</main>
    </div>
  );
}
