// content-bundle: returns all content needed offline, but only when the device's version is old.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders, json, requireEnv } from '../_shared/http.ts';
import { verifyToken } from '../_shared/token.ts';

type Row = Record<string, unknown>;

const src = (r: Row) => ({
  documentId: r.source_document_id as string,
  pages: r.pages as string,
  sourceType: (r.source_type as string) ?? 'manufacturer',
  verification: r.verification_status as string,
  ...(r.contradiction_note ? { contradictionNote: r.contradiction_note as string } : {}),
});

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders(req) });
  if (req.method !== 'POST') return json(req, { error: 'method' }, 405);

  try {
    // inside try: a missing secret returns a JSON 500 with CORS headers, not a bare runtime error
    const payload = await verifyToken(
      req.headers.get('x-access-token'),
      requireEnv('TOKEN_SECRET'),
      requireEnv('ACCESS_CODE_VERSION'),
    );
    if (!payload) return json(req, { error: 'unauthorized' }, 401);

    const { currentVersion } = (await req.json().catch(() => ({}))) as { currentVersion?: string | null };
    const db = createClient(requireEnv('SUPABASE_URL'), requireEnv('SUPABASE_SERVICE_ROLE_KEY'));

    const meta = await db.from('content_meta').select('version, updated_at').eq('id', 1).maybeSingle();
    if (meta.error) throw meta.error;
    const version = (meta.data?.version as string | undefined) ?? 'empty';
    if (currentVersion && currentVersion === version) return json(req, { upToDate: true });

    const q = async (table: string, order?: string) => {
      let query = db.from(table).select('*');
      if (order) query = query.order(order);
      const { data, error } = await query;
      if (error) throw error;
      return (data ?? []) as Row[];
    };

    const [docs, unitRows, siteValues, codes, trees, steps, procs, procSteps, tasks, parts, notes] = await Promise.all([
      q('source_documents'),
      q('unit_profile'),
      q('site_values'),
      q('event_codes', 'code'),
      q('fault_trees'),
      q('fault_tree_steps', 'step_order'),
      q('procedures'),
      q('procedure_steps', 'step_order'),
      q('maintenance_tasks'),
      q('parts'),
      q('field_notes'),
    ]);

    const unit = unitRows[0] ?? {};
    const bundle = {
      version,
      generatedAt: new Date().toISOString(),
      isDemo: false,
      documents: docs.map((d) => ({ id: d.id, code: d.code, title: d.title, revision: d.revision ?? '' })),
      unit: {
        model: 'RZ104',
        serialNumber: unit.serial_number ?? null,
        lampCount: unit.lamp_count ?? 0,
        ballastCount: unit.ballast_count ?? null,
        ballastVersion: unit.ballast_version ?? null,
        hasUltrasonicCleaner: unit.has_ultrasonic_cleaner ?? null,
      },
      siteValues: siteValues.map((s) => ({
        key: s.key,
        value: s.value === null ? null : Number(s.value),
        unit: s.unit,
        status: s.status,
        ...(s.source ? { source: s.source } : {}),
        ...(s.entered_by ? { enteredBy: s.entered_by } : {}),
        ...(s.entered_at ? { enteredAt: s.entered_at } : {}),
      })),
      eventCodes: codes.map((c) => ({
        code: c.code,
        eventLogText: c.event_log_text,
        popupMessage: c.popup_message ?? '',
        severity: c.severity,
        category: c.category,
        nameHe: c.name_he,
        meaningHe: c.meaning_he,
        coverage: c.coverage,
        ...(c.tree_key ? { treeKey: c.tree_key } : {}),
        source: src(c),
      })),
      faultTrees: trees.map((t) => ({
        key: t.key,
        titleHe: t.title_he,
        meaningHe: t.meaning_he,
        severity: t.severity,
        disinfectionNoteHe: t.disinfection_note_he,
        firstActionHe: t.first_action_he,
        returnToNormalHe: t.return_to_normal_he,
        isMapped: t.is_mapped,
        source: src(t),
        steps: steps
          .filter((s) => s.tree_key === t.key)
          .map((s) => ({
            id: s.id,
            order: s.step_order,
            role: s.role,
            instructionHe: s.instruction_he,
            ...(s.check_question_he ? { checkQuestionHe: s.check_question_he } : {}),
            answerType: s.answer_type,
            ...(s.on_yes ? { onYes: s.on_yes } : {}),
            ...(s.on_no ? { onNo: s.on_no } : {}),
            safetyGate: s.safety_gate,
            isSettingCheck: s.is_setting_check,
            source: src(s),
          })),
      })),
      procedures: procs.map((p) => ({
        key: p.key,
        titleHe: p.title_he,
        role: p.role,
        ...(p.condition ? { condition: p.condition } : {}),
        safetyGates: p.safety_gates ?? [],
        toolsHe: p.tools_he ?? [],
        partNumbers: p.part_numbers ?? [],
        source: src(p),
        steps: procSteps
          .filter((s) => s.procedure_key === p.key)
          .map((s) => ({
            order: s.step_order,
            instructionHe: s.instruction_he,
            ...(s.caution_he ? { cautionHe: s.caution_he } : {}),
            ...(s.figure_page ? { figurePage: s.figure_page } : {}),
            source: src(s),
          })),
      })),
      maintenanceTasks: tasks.map((m) => ({
        id: m.id,
        titleHe: m.title_he,
        interval: m.interval,
        role: m.role,
        ...(m.procedure_key ? { procedureKey: m.procedure_key } : {}),
        ...(m.note_he ? { noteHe: m.note_he } : {}),
        source: src(m),
      })),
      parts: parts.map((p) => ({ partNumber: p.part_number, description: p.description, category: p.category })),
      fieldNotes: notes
        .filter((n) => n.approved)
        .map((n) => ({ targetType: n.target_type, targetId: n.target_id, textHe: n.text_he })),
    };

    return json(req, { upToDate: false, bundle });
  } catch (err) {
    console.error('content-bundle', err);
    return json(req, { error: 'server' }, 500);
  }
});
