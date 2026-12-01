// Recognises a question that is only an event code: "14", "קוד 14", "code 14", "תקלה מספר 14", "#14".
// Such a question opens the fault card from the local list, without Gemini and without network.
// A sentence that also contains other words ("קוד 14 אחרי החלפת מנורה") is a free question and goes to the chat.
const CODE_ONLY = /^(?:(?:קוד|code|event|אירוע|תקלה)\s*(?:מס(?:פר|['׳])?\.?\s*)?)?#?\s*(\d{1,3})$/i;

export function codeOnly(text: string): number | null {
  const t = text.trim().replace(/[.:!?]+$/, '').trim();
  const m = t.match(CODE_ONLY);
  return m ? Number(m[1]) : null;
}
