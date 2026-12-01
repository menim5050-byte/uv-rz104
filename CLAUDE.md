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

## Repository rules

- This repository is PUBLIC. Never commit manufacturer manual text, fault-tree content, site values, screenshots from the site, `.env`, or any key.
- Content lives in Supabase and in the private repository `uv-rz104-content`.
- `src/data/demoBundle.ts` holds placeholders only, clearly marked as demo.

## Tech

- React + TypeScript + Vite + Tailwind CSS v4, PWA (vite-plugin-pwa), base path `/uv-rz104/`.
- Supabase: all tables have RLS on with no public policies. Only Edge Functions read and write, after checking the team-code token.
- Hebrew RTL UI. Wrap English terms, codes and units in LTR (`<Ltr>` or `<BidiText>`).
- Theme: Dark Industrial – bg #0F172A, cards #1E293B, accent #3B82F6; red for warnings only.
- Bash only (no PowerShell).
- Before finishing: `npx tsc -b` with no errors and `npm run build` passes; check mobile (390px) and desktop.
