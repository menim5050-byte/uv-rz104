// Topics from chapters 9–10 of PE12A000E that have no fixed card yet: each one is answered from the manual through the chat.
// "card" = the fixed card that replaces the topic once it is loaded.
export const TOPICS: { title: string; q: string; ltr?: string; card?: string }[] = [
  { title: 'החלפת מנורת UV', q: 'איך מחליפים מנורת UV, צעד אחר צעד?' },
  { title: 'ניקוי או החלפת שרוול קוורץ וטבעות O', q: 'איך מנקים או מחליפים שרוול קוורץ וטבעות O-ring?' },
  { title: 'ניקוי כימי', ltr: 'CIP', q: 'איך מבצעים ניקוי כימי CIP, צעד אחר צעד?' },
  { title: 'דיגום מיקרוביאלי', q: 'איך לוקחים דגימה מיקרוביאלית מהמערכת?' },
  { title: 'סבב בדיקה שגרתי', ltr: 'Walk-Around', q: 'מה בודקים בסבב הבדיקה השגרתי Walk-Around Inspection Tour?' },
  { title: 'כיבוי והפעלה של המערכת', q: 'איך מכבים ואיך מפעילים את המערכת בצורה נכונה?' },
  { title: 'בדיקת מנורות המערכת', q: 'איך בודקים את מנורות המערכת (Testing System Lamps)?', card: 'cfg-07-lamp-test' },
  { title: 'ניקוי או החלפת מוליך הגל של חיישן העוצמה', q: 'איך מנקים או מחליפים את ה-UV Intensity Wave Guide?' },
  { title: 'בדיקה והחלפה של חיישני UVIS', q: 'איך בודקים ומחליפים חיישני UVIS?', card: 'cfg-06-sensor-check' },
  { title: 'בדיקת מאווררי הקירור', q: 'איך בודקים ומנקים את מאווררי הקירור של מודול הבאלסט?' },
  { title: 'ניקוי אולטרסוני (אם מותקן)', q: 'איך עוצרים ומפעילים את הניקוי האולטרסוני?' },
  { title: 'צפייה ביומן האירועים ואישור התראות', q: 'איך רואים את יומן האירועים ומאשרים התראות?' },
];
