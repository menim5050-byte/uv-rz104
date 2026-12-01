import { useState } from 'react';
import { isDemoMode } from '../lib/api';
import { readLocal } from '../lib/storage';

export function AccessScreen({
  error,
  checking,
  onSubmit,
}: {
  error?: string;
  checking: boolean;
  onSubmit: (code: string, name: string) => void;
}) {
  const [code, setCode] = useState('');
  const [name, setName] = useState(() => readLocal('uv.userName') ?? '');

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center px-5 py-10">
      <div className="mb-8 text-center">
        <div className="text-3xl font-bold" dir="ltr">
          UV RZ104
        </div>
        <div className="mt-1 text-quiet">עוזר טכנאי לשטח</div>
      </div>

      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit(code, name);
        }}
      >
        <label className="block">
          <span className="mb-1 block font-semibold">השם שלך</span>
          <span className="mb-2 block text-sm text-quiet">יופיע ביומן ליד כל פעולה שתרשום.</span>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoComplete="name"
            className="min-h-14 w-full rounded-xl border border-line bg-card px-4 text-lg text-ink"
          />
        </label>

        <label className="block">
          <span className="mb-1 block font-semibold">קוד צוות</span>
          <span className="mb-2 block text-sm text-quiet">
            {isDemoMode ? 'במצב הדגמה כל קוד מתקבל.' : 'הקוד שקיבלת ממני. מקלידים אותו פעם אחת.'}
          </span>
          <input
            value={code}
            onChange={(e) => setCode(e.target.value)}
            type="password"
            autoComplete="off"
            dir="ltr"
            className="min-h-14 w-full rounded-xl border border-line bg-card px-4 text-lg text-ink"
          />
        </label>

        {error && (
          <p role="alert" className="row-iso rounded-lg border border-danger/50 bg-danger/10 p-3 text-danger">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={checking}
          className="min-h-14 w-full rounded-xl bg-accent px-4 text-lg font-semibold text-white disabled:opacity-50"
        >
          {checking ? 'בודק קוד…' : 'כניסה'}
        </button>
      </form>
    </div>
  );
}
