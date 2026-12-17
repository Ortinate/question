# Domain Map: TTU Graduate Employability Assessment

React 19 + TypeScript + Vite SPA backed by Supabase (`questionnaire_responses`) serving a public 7-section student questionnaire (`/`) and an authenticated `/admin` analytics dashboard.

## 1. Ubiquitous Language & Entry-Point Map

| Canonical Term | Exact Domain Meaning | Banned Synonyms (Do Not Use) | Entry Points (Plain Paths) |
| :--- | :--- | :--- | :--- |
| `QuestionnaireData` | Canonical TypeScript interface and `initialData` defaults for the 7-section employability JSONB payload. | `SurveyPayload`, `FormValues`, `AssessmentSchema` | `src/types/index.ts` |
| `questionnaire_responses` | Supabase PostgreSQL table (`id`, `created_at`, `data` JSONB) storing submitted assessments. | `survey_results`, `student_answers`, `form_entries` | `SETUP.md`, `src/components/QuestionnaireForm.tsx` |
| `Submission` | Persisted assessment wrapper (`{ id, created_at, data }`) from Supabase or `localStorage` fallback. | `AnswerSheet`, `RespondentRecord`, `SurveyEntry` | `src/components/AdminDashboard.tsx` |
| `ttuStructure` | Static TTU hierarchy mapping Faculties (`ttuFaculties`) to Departments (`ttuDepartments`). | `UniversityCatalog`, `SchoolDirectory`, `CollegeMap` | `src/data/ttuList.ts`, `src/components/Section1.tsx` |
| `QuestionnaireForm` | Public 7-section wizard (`Section1`–`Section7`) with draft auto-save and duplicate checks. | `SurveyWizard`, `AssessmentFlow`, `IntakeForm` | `src/components/QuestionnaireForm.tsx`, `src/App.tsx` |
| `AdminDashboard` | Authenticated `/admin` console for filtering, flagging, deleting, charting, and CSV export. | `AnalyticsPortal`, `Backoffice`, `ModeratorPanel` | `src/components/AdminDashboard.tsx`, `src/App.tsx` |
| `AdminLogin` | Email/password auth gate via `supabase.auth.signInWithPassword` protecting `/admin`. | `StaffSignIn`, `AuthPortal`, `ManagerLogin` | `src/components/AdminLogin.tsx`, `src/App.tsx` |
| `ResponseDetailModal` | Tabbed (`profile`, `skills`, `career`) printable detail view with Recharts skill radar chart. | `SubmissionDrawer`, `CandidateSheet`, `DetailPopup` | `src/components/ResponseDetailModal.tsx` |
| `LikertScale` | 1–5 ordinal rating input for Section 3 skills and Section 5 entrepreneurship self-efficacy. | `RatingSlider`, `ScorePicker`, `StarScale` | `src/components/LikertScale.tsx`, `src/components/Section3.tsx` |

## 2. Strategic Module Boundaries

- **Layers:** `src/App.tsx` (routing + auth listener) -> `src/components/` (views, sections, primitives) -> `src/components/charts/`, `src/types/`, `src/data/`, `src/lib/`.
- **Leaf Purity:** `src/types/`, `src/data/`, and `src/lib/` never import from `src/components/`.
- **Single Backend Client:** Only `src/lib/supabaseClient.ts` creates the Supabase client; all DB/auth calls use its exported `supabase` singleton.
- **Pure Sections & Charts:** `src/components/Section1.tsx`–`Section7.tsx` and `src/components/charts/*` receive data/callbacks via props and never touch `supabase` or `localStorage`.
- **Single JSONB Contract:** `QuestionnaireData` in `src/types/index.ts` is the sole schema across form state, validation, JSONB persistence, charts, and CSV export.

## 3. Repo Merge-Danger Map

- **Two-Way Doors (Reversible — Move Fast):**
  - Form sections & UI primitives: `src/components/Section1.tsx`–`Section7.tsx`, `Input.tsx`, `Select.tsx`, `RadioGroup.tsx`, `LikertScale.tsx`, `Header.tsx`, `Footer.tsx`, `NotFound.tsx`, `ErrorBoundary.tsx`.
  - Read-only charts & modal: `src/components/charts/*`, `src/components/ResponseDetailModal.tsx`.
  - Static taxonomy & styles: `src/data/ttuList.ts`, `src/App.css`, `src/index.css`.
- **One-Way Doors (High Risk — Require Explicit Human Approval):**
  - **Auth & Access:** `src/App.tsx` (`/admin` session gate), `src/components/AdminLogin.tsx`, `src/lib/supabaseClient.ts`, `.env.local.example`.
  - **Persisted JSONB Schema:** `src/types/index.ts` (renaming/removing keys breaks live `questionnaire_responses.data` rows, duplicate filters, and CSV export) and `SETUP.md` (table DDL).
  - **Destructive DB Deletes:** `src/components/AdminDashboard.tsx` (`handleDelete` permanently removes `questionnaire_responses` rows).
  - **Deploy Routing:** `vercel.json` (production SPA rewrites).
