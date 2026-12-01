// Topics from chapters 9–10 of PE12A000E, answered from the manual through the chat.
// "card" = the fixed card that replaces the topic once it is loaded (stage 3, 1.12.2026: all but the event log).
export const TOPICS: { title: string; q: string; ltr?: string; card?: string }[] = [
  { title: 'החלפת מנורת UV', q: 'איך מחליפים מנורת UV, צעד אחר צעד?', card: 'mnt-07-lamp-replacement' },
  { title: 'ניקוי או החלפת שרוול קוורץ וטבעות O', q: 'איך מנקים או מחליפים שרוול קוורץ וטבעות O-ring?', card: 'mnt-10-quartz-sleeve' },
  { title: 'ניקוי כימי', ltr: 'CIP', q: 'איך מבצעים ניקוי כימי CIP, צעד אחר צעד?', card: 'mnt-11-cip' },
  { title: 'דיגום מיקרוביאלי', q: 'איך לוקחים דגימה מיקרוביאלית מהמערכת?', card: 'mnt-05-sampling' },
  { title: 'סבב בדיקה שגרתי', ltr: 'Walk-Around', q: 'מה בודקים בסבב הבדיקה השגרתי Walk-Around Inspection Tour?', card: 'mnt-02-walkaround' },
  { title: 'כיבוי והפעלה של המערכת', q: 'איך מכבים ואיך מפעילים את המערכת בצורה נכונה?', card: 'mnt-04-startup' },
  { title: 'בדיקת מנורות המערכת', q: 'איך בודקים את מנורות המערכת (Testing System Lamps)?', card: 'cfg-07-lamp-test' },
  { title: 'ניקוי או החלפת מוליך הגל של חיישן העוצמה', q: 'איך מנקים או מחליפים את ה-UV Intensity Wave Guide?', card: 'mnt-08-wave-guide' },
  { title: 'בדיקה והחלפה של חיישני UVIS', q: 'איך בודקים ומחליפים חיישני UVIS?', card: 'cfg-06-sensor-check' },
  { title: 'בדיקת מאווררי הקירור', q: 'איך בודקים ומנקים את מאווררי הקירור של מודול הבאלסט?', card: 'mnt-06-ballast-fans' },
  { title: 'ניקוי אולטרסוני (אם מותקן)', q: 'איך עוצרים ומפעילים את הניקוי האולטרסוני?', card: 'cfg-12-cleaner' },
  { title: 'צפייה ביומן האירועים ואישור התראות', q: 'איך רואים את יומן האירועים ומאשרים התראות?' },
];
