import type { ContentBundle, SourceRef } from '../types/content';

// DEMO CONTENT ONLY.
// This repository is public, so no text from the manufacturer's manual is kept here.
// Real content is loaded from Supabase behind the team access code.

const demoSource: SourceRef = {
  documentId: 'demo',
  pages: '—',
  sourceType: 'manufacturer',
  verification: 'unverified',
};

export const demoBundle: ContentBundle = {
  version: 'demo-1',
  generatedAt: '2026-12-01T00:00:00Z',
  isDemo: true,
  documents: [{ id: 'demo', code: 'DEMO', title: 'תוכן לדוגמה בלבד', revision: '—' }],
  unit: {
    model: 'RZ104',
    serialNumber: null,
    lampCount: 2,
    ballastCount: null,
    ballastVersion: null,
    hasUltrasonicCleaner: null,
  },
  siteValues: [
    { key: 'min_dose', value: null, unit: 'mJ/cm²', status: 'not_set' },
    { key: 'set_for_dose', value: null, unit: 'mJ/cm²', status: 'not_set' },
    { key: 'max_dose', value: null, unit: 'mJ/cm²', status: 'not_set' },
    { key: 'min_flow', value: null, unit: 'm³/h', status: 'not_set' },
    { key: 'max_flow', value: null, unit: 'm³/h', status: 'not_set' },
    { key: 'flow_delay', value: null, unit: '', status: 'not_set' },
    { key: 'min_uvt', value: null, unit: '%', status: 'not_set' },
    { key: 'max_temp', value: null, unit: '°C', status: 'not_set' },
  ],
  eventCodes: [
    { code: 2, eventLogText: 'Dose Too Low', popupMessage: '', severity: 'user_defined', category: 'dose', nameHe: 'מנה נמוכה', meaningHe: 'תוכן לדוגמה.', coverage: 'chapter', source: demoSource },
    { code: 9, eventLogText: 'Low Flow', popupMessage: '', severity: 'shutdown', category: 'flow', nameHe: 'ספיקה נמוכה', meaningHe: 'תוכן לדוגמה.', coverage: 'chapter', source: demoSource },
    { code: 11, eventLogText: 'Transmission Low', popupMessage: '', severity: 'user_defined', category: 'uvt', nameHe: 'UVT נמוך', meaningHe: 'תוכן לדוגמה.', coverage: 'chapter', source: demoSource },
    { code: 4, eventLogText: 'Temp. Too High', popupMessage: '', severity: 'warning', category: 'temp', nameHe: 'טמפרטורה גבוהה', meaningHe: 'תוכן לדוגמה.', coverage: 'chapter', source: demoSource },
    { code: 14, eventLogText: 'Lamp Ignition', popupMessage: '', severity: 'warning', category: 'lamp', nameHe: 'כשל הצתה', meaningHe: 'תוכן לדוגמה.', coverage: 'chapter', treeKey: 'event:14', source: demoSource },
    { code: 45, eventLogText: 'PS Fault', popupMessage: '', severity: 'shutdown', category: 'lamp', nameHe: 'תקלת ספק כוח', meaningHe: 'תוכן לדוגמה.', coverage: 'voltage_table', source: demoSource },
    { code: 46, eventLogText: 'Communication Error', popupMessage: '', severity: 'warning', category: 'power_comm', nameHe: 'תקלת תקשורת', meaningHe: 'תוכן לדוגמה.', coverage: 'chapter', source: demoSource },
    { code: 20, eventLogText: 'Lamps On', popupMessage: '', severity: 'log_only', category: 'info', nameHe: 'המנורות דולקות', meaningHe: 'תוכן לדוגמה.', coverage: 'info', source: demoSource },
  ],
  faultTrees: [
    {
      key: 'event:14',
      titleHe: 'כשל הצתה (דוגמה)',
      meaningHe: 'זהו כרטיס לדוגמה, שמראה את מבנה הכרטיס. התוכן האמיתי ייטען מהשרת אחרי אישורך.',
      severity: 'warning',
      disinfectionNoteHe: 'דוגמה לשורה שאומרת אם יש כרגע חיטוי UV.',
      firstActionHe: 'דוגמה לשורת "קודם כל": הפעולה הבטוחה הראשונה למפעיל.',
      returnToNormalHe: 'דוגמה: Ready דולק, Dose ו־UVT בתחום, ואין התראה פעילה.',
      isMapped: false,
      source: demoSource,
      steps: [
        {
          id: 's1',
          order: 1,
          role: 'operator',
          instructionHe: 'דוגמה: צעד שהמפעיל עושה מהמסך, בלי לפתוח ארון.',
          checkQuestionHe: 'הצלחת לבצע?',
          answerType: 'yes_no',
          onYes: 's2',
          onNo: 's2',
          safetyGate: 'none',
          isSettingCheck: false,
          source: demoSource,
        },
        {
          id: 's2',
          order: 2,
          role: 'operator',
          instructionHe: 'דוגמה: השווה ערך במסך לערך האתר המאושר. לא משנים הגדרה.',
          checkQuestionHe: 'הערך שבמסך תואם לערך המאושר?',
          answerType: 'yes_no',
          onYes: 's3',
          onNo: 'stop_service',
          safetyGate: 'none',
          isSettingCheck: true,
          source: demoSource,
        },
        {
          id: 's3',
          order: 3,
          role: 'authorized',
          instructionHe: 'דוגמה: צעד של טכנאי מורשה, אחרי בידוד חשמל.',
          checkQuestionHe: 'נמצאה תקלה?',
          answerType: 'yes_no',
          onYes: 'stop_service',
          onNo: 'resolved',
          safetyGate: 'electrical_isolation',
          isSettingCheck: false,
          source: demoSource,
        },
      ],
    },
  ],
  procedures: [
    { key: 'demo-operator', titleHe: 'דוגמה: נוהל של מפעיל', role: 'operator', safetyGates: [], toolsHe: [], partNumbers: [], steps: [], source: demoSource },
    { key: 'demo-authorized', titleHe: 'דוגמה: נוהל של טכנאי מורשה', role: 'authorized', safetyGates: ['electrical_isolation', 'hot_lamp'], toolsHe: [], partNumbers: [], steps: [], source: demoSource },
    { key: 'demo-cleaner', titleHe: 'דוגמה: ניקוי אולטרסוני', role: 'operator', condition: 'if_ultrasonic_installed', safetyGates: [], toolsHe: [], partNumbers: [], steps: [], source: demoSource },
  ],
  maintenanceTasks: [],
  parts: [],
  fieldNotes: [],
};
