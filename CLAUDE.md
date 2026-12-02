# CLAUDE.md – UV RZ104

Field assistant for one Atlantium RZ104 UV water-treatment unit (2 lamps). Owner and professional authority: Meni.
The approved specs are the three gate documents (Gate 1 spec, Gate 2 logic, Gate 3 data), approved 1.12.2026.

## Working rules

1. Four gates: Spec → Logic → Data → UI. Do not skip a gate or change approved logic without Meni's explicit approval.
2. One change at a time for logic and DB work. Show the plan first, run a check after, and report what changed, how it was checked, and what is still open.
3. Simplicity first: the main user is a field technician facing a fault who does not know the system well. Home screen = "יש תקלה", "איך עושים", one ask bar. At most 3 taps to the first step.
4. If an engineering fact is missing, do not guess. Say what is missing.

## Content and safety rules

- Every professional value shows its source (document + page) and verification status (verified / partially_verified / unverified). Only Meni sets `verified`.
- Site values (Min Dose, Set For, flow limits, UVT, temperature) have no defaults. Missing = "לא נקבע".
- Never suggest changing a threshold, model, lamp count or polarity, or resetting lamp hours, to clear an alarm. A "setting" cause is shown as a check against the approved site value.
- Ready / On / a lit lamp is not proof of disinfection. Screen Off and Tech Monitor "Lamp Off" are not electrical isolation.
- Service steps open only after the safety-gate checklist (electrical isolation, pressure release, hot lamp, UV exposure).
- Disinfection deviation: the first action is a water sample for lab testing, per site procedure.
- The app never sends commands to equipment (no Modbus in v1).

## Content conventions (1.12.2026)

- Procedure keys: `cfg-NN-*` = controller settings & calibration group, `mnt-NN-*` = maintenance; the how-to list sorts by key.
- Maintenance cards (stage 3): mnt-02 … mnt-12 (walk-around, shutdown, startup, sampling, ballast fans, lamp, wave guide, mirror, quartz sleeve, CIP, breather caps). Where the manual works with power on (one lamp while others run, closing breather caps while running), the card follows the site rule and says so. A step with a gate token never restores power; the step before it switches off.
- A chat topic in `src/lib/topics.ts` with `card` disappears once that card is in the bundle.
- Figures (2.12.2026, Meni: as many screens as possible): table `figures` (page, WebP as base64, hash), built in the private repo (`seed/build_figures.py`, step → page in `seed/figure_map.py`) and loaded with admin `upsert`. The bundle carries only the index; `src/lib/figures.ts` downloads missing images in the background (content-bundle `figurePages`, 12 per call) into IndexedDB, so they work offline and a text update does not download them again. A step (procedure or fault card, `fault_tree_steps.figure_page` since 2.12.2026) shows the figure of its `figure_page` (`src/components/StepFigure.tsx`), tap = full screen; an image missing on the device is fetched at once when online, otherwise the page number shows. Settings shows the content version and how many figures are on the phone, with a download button. Fault-card mapping: `FAULT_FIGURE_MAP` in `seed/figure_map.py`. Figures never go into this public repo.
- `{site:<key>}` inside a step shows the approved site value, or "לא נקבע". A card never recommends a threshold number of its own.
- A note that is not from the manual is labelled in the text: "נוהל אתר (לא מהספר)". Contradictions in the manual go in `contradiction_note`; gaps are written as "חסר בספר: …".
- Content is loaded through the `admin` function (`upsert`) with a one-time nonce, then `set_version` must be raised, or devices keep the old bundle.
- **Site rule (Meni, 1.12.2026): before any physical work on the unit – a general power disconnect.** `gatesFor()` in `src/lib/safety.ts` puts electrical isolation before any other gate, in fault cards, procedure cards and chat answers. The assist server adds it too when a chat step names physical work.
- A procedure step asks its own gate with `{gate:<name>}` in its text; the gate opens right before that step. Cards with gates have no "all steps" list.
- Only Meni changes the Gemini key, the API or how AI is used. `set_key` checks the `ADMIN_CODE` secret (team code until it is set), with a 10-minute lock after 5 wrong codes.
- Book first, network only for special cases: everything in the manual must work from the device without Gemini.
  The ask bar works offline: a code opens its card; any other question shows local matches first (`src/lib/localSearch.ts`:
  codes, fault cards, procedure cards, topics) and asks Gemini only on a button. Routes ending in `?chat` (a topic or a
  "מה עושים?" button) ask the chat at once. When Gemini is busy or out of quota, the server returns `status: 'excerpts'`
  – the matching manual pages – instead of an error.
- Progress in a card is saved on the device (`src/lib/progress.ts`, 3 days); on resume the gate of the current step is asked again.
- Gemini answers: models are tried in order (`GEN_MODELS`, last = gemini-3.5-flash-lite as a backup, approved by Meni); 404, 5xx, no answer and 429 move to the next model, a key problem stops at once.
- `app_settings` accepts only the keys listed in its CHECK constraint – add a migration before writing a new key.
- Open findings and the improvement plan: `docs/REVIEW.md` (public, no manual text); translation findings: `uv-rz104-content/seed/REVIEW-content.md`; maintenance-card check: `uv-rz104-content/seed/REVIEW-mnt.md`.

## Repository rules

- This repository is PUBLIC. Never commit manufacturer manual text, fault-tree content, site values, screenshots from the site, `.env`, or any key.
- Content lives in Supabase and in the private repository `uv-rz104-content`.
- `src/data/demoBundle.ts` holds placeholders only, clearly marked as demo.

## Tech

- React + TypeScript + Vite + Tailwind CSS v4, PWA (vite-plugin-pwa), base path `/uv-rz104/`.
- Supabase: all tables have RLS on with no public policies. Only Edge Functions read and write, after checking the device token.
- **Open entry (Meni, 2.12.2026):** no team code to enter the app – whoever has the link gets in. `verify-access` gives a device token without a code (`OPEN_ACCESS = true`, at most 20 tokens per IP per 10 minutes); the app connects by itself, renews an expired token by itself, and has no sign-out. Setting `OPEN_ACCESS = false` and redeploying brings the code screen back. Only the manager section (Gemini key) keeps a code: `ADMIN_CODE` (the team code until it is set).
- Hebrew RTL UI. Wrap English terms, codes and units in LTR (`<Ltr>` or `<BidiText>`).
- Theme: Dark Industrial – bg #0F172A, cards #1E293B, accent #3B82F6; red for warnings only.
- Bash only (no PowerShell).
- Before finishing: `npx tsc -b` with no errors and `npm run build` passes; check mobile (390px) and desktop.
