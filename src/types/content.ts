// Shared types between the server functions and the screens (Gate 3, approved 1.12.2026).

export type VerificationStatus = 'verified' | 'partially_verified' | 'unverified';
export type SourceType = 'manufacturer' | 'hebrew_guide' | 'field_note';
export type Severity = 'none' | 'caution' | 'warning' | 'shutdown' | 'log_only' | 'user_defined';
export type Role = 'operator' | 'authorized' | 'electrician' | 'atlantium';
export type SafetyGate = 'none' | 'electrical_isolation' | 'pressure_release' | 'hot_lamp' | 'uv_exposure';

export interface SourceRef {
  documentId: string; // source_documents.id
  pages: string; // "173-174"
  sourceType: SourceType;
  verification: VerificationStatus;
  contradictionNote?: string;
}

export type SiteValueKey =
  | 'min_dose'
  | 'set_for_dose'
  | 'max_dose'
  | 'min_flow'
  | 'max_flow'
  | 'flow_delay'
  | 'min_uvt'
  | 'max_temp';

export interface SiteValue {
  key: SiteValueKey;
  value: number | null; // null = not set
  unit: string; // as shown on the HMI
  status: 'not_set' | 'entered' | 'verified';
  source?: 'commissioning_report' | 'hmi_photo' | 'manual_entry';
  enteredBy?: string;
  enteredAt?: string; // ISO date
}

export interface UnitProfile {
  model: 'RZ104';
  serialNumber: string | null;
  lampCount: number;
  ballastCount: number | null; // to verify on nameplate
  ballastVersion: string | null;
  hasUltrasonicCleaner: boolean | null;
}

export type EventCategory = 'dose' | 'flow' | 'uvt' | 'temp' | 'lamp' | 'power_comm' | 'calibration' | 'info';

export interface EventCode {
  code: number;
  eventLogText: string; // English, as in the event log
  popupMessage: string;
  severity: Severity;
  category: EventCategory;
  nameHe: string;
  meaningHe: string;
  coverage: 'chapter' | 'voltage_table' | 'mapped' | 'calibration' | 'info';
  treeKey?: string; // "event:14"
  source: SourceRef;
}

export interface FaultTreeStep {
  id: string;
  order: number;
  role: Role;
  instructionHe: string;
  checkQuestionHe?: string;
  answerType: 'yes_no' | 'value' | 'none';
  onYes?: string; // step id | 'resolved' | 'stop_service'
  onNo?: string;
  safetyGate: SafetyGate;
  isSettingCheck: boolean; // compare to approved site value, never "change it"
  figurePage?: number; // manual figure shown under the step (2.12.2026)
  source: SourceRef;
}

export interface FaultTree {
  key: string; // "event:14" | "voltage:300"
  titleHe: string;
  meaningHe: string;
  severity: Severity;
  disinfectionNoteHe: string;
  firstActionHe: string;
  returnToNormalHe: string;
  isMapped: boolean;
  steps: FaultTreeStep[];
  source: SourceRef;
}

export interface ProcedureStep {
  order: number;
  instructionHe: string;
  cautionHe?: string;
  figurePage?: number;
  source: SourceRef;
}

export interface Procedure {
  key: string;
  titleHe: string;
  role: Role;
  condition?: 'if_ultrasonic_installed';
  safetyGates: SafetyGate[];
  toolsHe: string[];
  partNumbers: string[];
  steps: ProcedureStep[];
  source: SourceRef;
}

export interface MaintenanceTask {
  id: string;
  titleHe: string;
  interval: 'weekly' | 'monthly' | 'yearly' | 'as_needed';
  role: Role;
  procedureKey?: string;
  noteHe?: string;
  source: SourceRef;
}

export interface SourceDocument {
  id: string;
  code: string;
  title: string;
  revision: string;
}

// A figure from the manual (screen capture or photo) shown under procedure steps that point to its page.
// The bundle holds only this index; the image itself is fetched once and kept on the device by its hash.
export interface FigureRef {
  page: number;
  hash: string;
  width: number;
  height: number;
  source: SourceRef;
}

export interface ContentBundle {
  version: string;
  generatedAt: string;
  isDemo: boolean;
  documents: SourceDocument[];
  unit: UnitProfile;
  siteValues: SiteValue[];
  eventCodes: EventCode[];
  faultTrees: FaultTree[];
  procedures: Procedure[];
  maintenanceTasks: MaintenanceTask[];
  parts: { partNumber: string; description: string; category: 'consumable' | 'spare' }[];
  fieldNotes: { targetType: 'tree' | 'step' | 'procedure'; targetId: string; textHe: string }[];
  figures?: FigureRef[]; // missing in bundles from before 2.12.2026
}

export interface AskRequest {
  question: string;
  inputType: 'text' | 'voice' | 'photo';
  deviceId: string;
}

export interface AskResponse {
  status: 'answered' | 'not_found' | 'unverified' | 'limit_reached';
  nowHe?: string; // one line: what to do now
  steps?: { textHe: string; role: Role; source: SourceRef }[];
  doneWhenHe?: string;
  missingHe?: string; // when not found
  sources: SourceRef[];
}

export interface ScreenReading {
  // units as shown on the HMI; null = not readable in the photo
  isControllerScreen?: boolean;
  screen: 'main' | 'event_log' | 'monitor' | 'other';
  code?: number | null;
  unknownCode?: number;
  messageText?: string | null;
  dose?: number | null;
  uvt?: number | null;
  flow?: number | null;
  power?: number | null;
  temp?: number | null;
  ready?: boolean | null;
  confidence: 'high' | 'low';
  noteHe?: string | null;
}

// Answers from the assist server function.
export type AssistProblem = 'limit_reached' | 'no_key' | 'key_invalid' | 'key_permission' | 'quota' | 'service';
export type AnswerSource = SourceRef & { section?: string };

export interface AskAnswer {
  status: 'answered' | 'not_found' | 'excerpts' | AssistProblem;
  problem?: AssistProblem; // with 'excerpts': why Gemini could not answer
  excerpts?: (AnswerSource & { text: string })[]; // with 'excerpts': manual text and pages
  nowHe?: string;
  steps?: { textHe: string; role: Role; source: AnswerSource }[];
  doneWhenHe?: string;
  missingHe?: string;
  safetyGates?: Exclude<SafetyGate, 'none'>[];
  sampleFirst?: boolean;
  sources?: AnswerSource[];
  remaining?: number;
}

export interface AssistStatus {
  geminiKey: 'set' | 'missing';
  keySource?: 'env' | 'app';
  keyHint?: string;
  adminCodeSet?: boolean; // false = the server has no ADMIN_CODE yet, the team code still confirms a key change
  chunks: number;
  searchable: number;
  dailyLimit: number;
}

export interface ScreenReadResult {
  status: 'ok' | AssistProblem;
  reading?: ScreenReading;
}

export type LogEntry =
  | {
      kind: 'event';
      clientId: string;
      code: number;
      occurredAt: string;
      readings: Partial<ScreenReading>;
      stepsTaken: string[];
      outcome: 'resolved' | 'escalated' | 'open';
      partsReplaced: string[];
      doneByName: string;
    }
  | { kind: 'maintenance'; clientId: string; taskId: string; doneAt: string; doneByName: string; note?: string }
  | {
      kind: 'lamp';
      clientId: string;
      position: 1 | 2;
      serialNumber: string;
      installedAt: string;
      reason: string;
      doneByName: string;
    }
  | { kind: 'feedback'; clientId: string; chatLogId: string; helped: boolean };
