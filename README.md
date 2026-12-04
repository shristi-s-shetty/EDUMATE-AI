# Edumate AI

**Your AI Teaching Assistant. Your Classroom. Your Control.**

Edumate AI is a full-stack React, TypeScript, Tailwind CSS, and Supabase teaching and learning workspace for mixed-ability classrooms across schools, colleges, and universities. Teachers provide lesson topics and learning goals while remaining in full control of every AI-generated lesson plan, differentiated worksheet, quiz, and schedule—nothing is published to students until explicitly approved by the teacher.

---

## Key Features

### Teacher Studio (`/teacher`)
- **Role-Based Auth & Secure Onboarding**: Email/password sign-in, password reset, and invite-code teacher promotion (`redeem_teacher_invite`), plus one-click **Demo Sandbox** mode when testing without live credentials.
- **Classes & Join Codes (`/teacher/classes`)**: Create classes with auto-generated 8-character join codes, view enrolled rosters, post announcements, and track session attendance.
- **AI Lesson Planner (`/teacher/lesson-planner`)**: Generates structured lesson plans plus differentiated **Support**, **Core**, and **Challenge** activities aligned to learning goals via the `generate-lesson-pack` Edge Function (with offline draft fallback in Demo Mode).
- **Teacher Approval & PDF Export (`/teacher/materials/:id`, `/teacher/materials-library`)**: Edit, regenerate, approve, publish to classes, or export classroom-ready PDFs with `jsPDF`. Unapproved drafts stay invisible to students.
- **Lesson Continuation (`/teacher/lessons/:id/continue`)**: Log completed vs. unfinished lesson sections and deterministically allocate remaining minutes into the next class session, flagging time overflow clearly.
- **Quiz Studio (`/teacher/quiz-studio`, `/teacher/question-bank`)**: Build quizzes with **Forms A, B, and C** (**10 questions each**), independent difficulty selection (`foundation`, `intermediate`, `advanced`), rotation/form assignment, deadline scheduling, and PDF export.
- **Performance Analytics (`/teacher/results`)**: Class mastery donut summary, submission tracking, score distributions, and PDF performance report export.
- **Right-Side Edumate AI Assistant**: Persistent drawer across Teacher and Student workspaces backed by `ai-assistant` Edge Function and conversation history (`ai_conversations`, `ai_messages`).

### Student Portal (`/student`)
- **Join Classes (`/student/join`)**: Preview and join a class using the teacher's 8-character join code.
- **Published Materials (`/student/classes/:id`, `/student/materials`)**: Read only teacher-approved and published lesson plans and Support/Core/Challenge resources.
- **Focused Quiz Assessment (`/student/quizzes/:assignmentId`)**: Distraction-free single-question view, 1–10 navigator, timer, fullscreen option, and honest tab-switch/blur monitoring warning banner (`quiz_visibility_events`) without claiming webcam/lockdown enforcement.
- **Results & Reminders (`/student/results`, `/student/notifications`)**: View submitted grades, question-level explanations after submission, and assignment due-date reminders.

---

## Tech Stack

- **Frontend**: React 19, TypeScript 5.7, Vite 6, React Router 7, Tailwind CSS 3 (`@rollup/wasm-node` override configured in `package.json` for environments where native Rollup DLLs are blocked)
- **PDF Generation**: `jsPDF` (client-side PDF export for approved lesson packs, quiz versions, and class performance reports)
- **Backend & Database**: Supabase PostgreSQL, Row Level Security (RLS), Supabase Auth, Private Supabase Storage buckets
- **Serverless AI & Reminders**: Supabase Edge Functions (`Deno`) calling OpenRouter (`OPENROUTER_API_KEY` stored strictly server-side)

---

## Quick Start (Local Development)

### 1. Install Dependencies
```bash
npm install
```
*(On Windows PowerShell if script execution policy blocks `npm.ps1`, run `npm.cmd install`.)*

### 2. Configure Public Environment Variables
Copy `.env.example` to `.env.local`:
```bash
cp .env.example .env.local
```
Edit `.env.local` and fill in your two **public** values from **Supabase Dashboard → Project Settings → API**:
```env
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_ANON_KEY=your-supabase-publishable-or-anon-key
```
> **Security Note:** Never add `SUPABASE_SERVICE_ROLE_KEY`, database passwords, or `OPENROUTER_API_KEY` to `.env.local` or any `VITE_*` variable.

*Note: If `.env.local` is not configured yet, the app launches cleanly and allows testing all workflows immediately via **Demo Teacher** and **Demo Student** buttons on `/login`.*

### 3. Start the Development Server
```bash
npm run dev
```
Open `http://localhost:5173/`.

### 4. Production Build & Typecheck
```bash
npm run typecheck
npm run build
npm run preview
```

---

## Supabase Setup Checklist

See [`SUPABASE_SETUP.md`](./SUPABASE_SETUP.md) for the full step-by-step SQL and Auth setup instructions:

1. **`supabase/migrations/001_initial_schema.sql`** — Already executed (`Success. No rows returned`). Do **not** rerun.
2. **`supabase/migrations/002_complete_setup.sql`** — Run once in **Supabase Dashboard → SQL Editor** to create the remaining tables (`materials`, `announcements`, `attendance_records`, `quiz_visibility_events`, `ai_conversations`, `ai_messages`, `teacher_invites`), hardened Auth trigger, private storage buckets, and analytics views.
3. **`supabase/verify_database.sql`** — Run in **SQL Editor** afterward to verify RLS, functions, policies, and storage buckets.
4. **Auth Redirects** — In **Authentication → URL Configuration**, set Site URL to `http://localhost:5173` and add `http://localhost:5173/**` (plus your deployed Vercel URL) to Redirect URLs.

---

## Deploying Supabase Edge Functions (AI & Reminders)

The Edge Functions in `supabase/functions/` require the Supabase CLI (`npx supabase` or global `supabase`):

```bash
# 1. Link your project
supabase link --project-ref <your-project-ref>

# 2. Set server-only secrets (never expose in frontend)
supabase secrets set OPENROUTER_API_KEY=<your-openrouter-key>
# Optional model override:
supabase secrets set OPENROUTER_MODEL=openai/gpt-4o-mini

# 3. Deploy all functions
supabase functions deploy generate-lesson-pack
supabase functions deploy generate-quiz-forms
supabase functions deploy ai-assistant
supabase functions deploy schedule-reminders
```

---

## Deploying Frontend to Vercel

1. Push the repository to GitHub/GitLab.
2. Import the project in **Vercel** (`Framework Preset: Vite`, `Build Command: npm run build`, `Output Directory: dist`).
3. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in **Vercel → Project Settings → Environment Variables**.
4. Add your production `https://<your-app>.vercel.app/**` URL to **Supabase Dashboard → Authentication → URL Configuration → Redirect URLs**.
