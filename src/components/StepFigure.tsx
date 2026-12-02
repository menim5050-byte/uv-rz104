import { useEffect, useState } from 'react';
import { Ltr } from './ui';
import { ensureFigure, loadFigure, onFiguresChanged } from '../lib/figures';
import type { FigureRef } from '../types/content';

// The manual's figure for this step: a screen capture or photo, kept on the device. Tap opens it full screen.
export function StepFigure({ page, figure }: { page: number; figure: FigureRef | undefined }) {
  const [src, setSrc] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [zoomed, setZoomed] = useState(false);

  useEffect(() => {
    if (!figure) return;
    let alive = true;
    const load = () => void loadFigure(figure).then((url) => alive && setSrc(url));
    // not on the device yet: ask for this one image now instead of waiting for the background download
    void ensureFigure(figure).then((url) => alive && url && setSrc(url));
    const off = onFiguresChanged(load);
    return () => {
      alive = false;
      off();
    };
  }, [figure]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  if (!figure || !src) {
    return (
      <p className="row-iso mt-3 text-sm text-quiet">
        תמונת המסך בספר: עמ׳ <Ltr>{page}</Ltr>
        {figure && (navigator.onLine ? ' (טוען את התמונה…)' : ' (התמונה תיטען כשיש רשת)')}
      </p>
    );
  }
  const label = `איור מהספר, עמוד ${page}`;
  return (
    <figure className="mt-4">
      <button
        type="button"
        onClick={() => {
          setZoomed(false);
          setOpen(true);
        }}
        className="block w-full overflow-hidden rounded-lg border border-line bg-white"
        aria-label={`${label} – לחץ להגדלה`}
      >
        <img
          src={src}
          alt={label}
          width={figure.width}
          height={figure.height}
          className="mx-auto h-auto max-h-80 w-auto max-w-full"
        />
      </button>
      <figcaption className="row-iso mt-1 text-sm text-quiet">
        איור מהספר, עמ׳ <Ltr>{page}</Ltr> · לחץ להגדלה
      </figcaption>
      {open && (
        <div role="dialog" aria-modal="true" aria-label={label} className="fixed inset-0 z-50 flex flex-col bg-black/95">
          <div className="flex items-center justify-between gap-3 p-3 text-white">
            <span className="row-iso text-sm">
              עמ׳ <Ltr>{page}</Ltr> · לחץ על התמונה כדי להגדיל או להקטין
            </span>
            <button type="button" onClick={() => setOpen(false)} className="min-h-12 shrink-0 rounded-lg bg-white/15 px-5 text-white">
              סגור
            </button>
          </div>
          <div className="flex-1 overflow-auto" dir="ltr">
            <img
              src={src}
              alt={label}
              onClick={() => setZoomed((z) => !z)}
              className={`mx-auto bg-white ${zoomed ? 'w-[220%] max-w-none' : 'w-full max-w-4xl'}`}
            />
          </div>
        </div>
      )}
    </figure>
  );
}
