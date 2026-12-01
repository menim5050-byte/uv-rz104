import type { AssistProblem } from '../types/content';

// One Hebrew explanation per server problem, used by chat, photo and voice.
export const problemText: Record<AssistProblem, string> = {
  limit_reached: 'הגעת למגבלת השאלות היומית במכשיר הזה. כרטיסי התקלה ממשיכים לעבוד.',
  no_key: 'מפתח Gemini עוד לא הוזן. מני מזין אותו פעם אחת: הגדרות ← מפתח Gemini.',
  key_invalid: 'Google לא מקבלת את מפתח Gemini השמור. צריך להזין מפתח חדש: הגדרות ← מפתח Gemini.',
  key_permission: 'למפתח Gemini אין הרשאה להשתמש ב־Gemini API. צריך לבדוק את המפתח ב־Google AI Studio.',
  quota: 'המכסה של מפתח Gemini נגמרה כרגע. נסה שוב מאוחר יותר.',
  service: 'השירות של Google לא זמין כרגע. נסה שוב בעוד כמה דקות.',
};

export const keyProblems: AssistProblem[] = ['no_key', 'key_invalid', 'key_permission'];
