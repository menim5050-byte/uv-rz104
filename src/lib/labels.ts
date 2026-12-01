import type { EventCategory, Role, SafetyGate, Severity, VerificationStatus } from '../types/content';

export const roleLabel: Record<Role, string> = {
  operator: 'מפעיל',
  authorized: 'טכנאי מורשה',
  electrician: 'חשמלאי',
  atlantium: 'אטלנטיום',
};

export const severityLabel: Record<Severity, string> = {
  none: 'None',
  caution: 'Caution',
  warning: 'Warning',
  shutdown: 'Shut-Down',
  log_only: 'הודעת יומן',
  user_defined: 'לפי הגדרת האתר',
};

export const categoryLabel: Record<EventCategory, string> = {
  dose: 'מנה',
  flow: 'ספיקה',
  uvt: 'UVT',
  temp: 'טמפרטורה',
  lamp: 'מנורה',
  power_comm: 'חשמל ותקשורת',
  calibration: 'כיול',
  info: 'הודעות מידע',
};

export const categoryOrder: EventCategory[] = ['dose', 'flow', 'uvt', 'temp', 'lamp', 'power_comm', 'calibration', 'info'];

export const safetyGateLabel: Record<Exclude<SafetyGate, 'none'>, { title: string; checks: string[] }> = {
  electrical_isolation: {
    title: 'ניתוק חשמל כללי',
    checks: [
      'בוצע ניתוק כללי של החשמל ליחידה, והמפסק נעול (כלל האתר: לפני כל עבודה פיזית ביחידה)',
      'הוצב שלט אזהרה על המפסק ועל מסך הבקר',
      'היעדר מתח אומת בידי מי שמוסמך לכך',
    ],
  },
  pressure_release: {
    title: 'שחרור לחץ וניקוז',
    checks: ['ברזי הניתוק בכניסה וביציאה סגורים', 'הלחץ שוחרר והתא נוקז לפי הנוהל'],
  },
  hot_lamp: {
    title: 'מנורה חמה',
    checks: ['עברו לפחות 10 דקות מכיבוי המנורה', 'יש כפפות כותנה לבנות, ואין מגע ביד חשופה בקוורץ'],
  },
  uv_exposure: {
    title: 'חשיפה לקרינת UV',
    checks: ['יש מיגון עיניים מתאים ושרוולים ארוכים', 'הוצבו שלטי אזהרה במרחק 1 מ׳ מהיחידה', 'אין מבט ישיר לפתחים'],
  },
};

export const verificationLabel: Record<VerificationStatus, string> = {
  verified: 'אושר',
  partially_verified: 'לא אושר סופית',
  unverified: 'לאימות',
};

export const sourceTypeLabel = {
  manufacturer: 'יצרן',
  hebrew_guide: 'מדריך עברי',
  field_note: 'הערת שטח – מני',
} as const;
