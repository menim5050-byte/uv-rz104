import { Fragment } from 'react';

// Wraps every Latin/number run (English terms, codes, units such as mJ/cm² or m³/h)
// in an isolated left-to-right span, so punctuation and units do not jump inside Hebrew text.
const TOKEN = String.raw`[A-Za-z0-9](?:[A-Za-z0-9.,%/°²³µ_\-]*[A-Za-z0-9%°²³])?`;
const RUN = new RegExp(`(${TOKEN}(?:[ \\u00A0]+${TOKEN})*)`, 'g');

export function BidiText({ text }: { text: string }) {
  const parts = text.split(RUN);
  return (
    <>
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <span key={i} dir="ltr" className="inline-block">
            {part}
          </span>
        ) : (
          <Fragment key={i}>{part}</Fragment>
        ),
      )}
    </>
  );
}
