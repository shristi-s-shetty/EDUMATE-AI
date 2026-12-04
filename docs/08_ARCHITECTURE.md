# Edumate AI — Technical Architecture

## 1. Architecture goals

- Use a small, understandable stack.
- Keep AI provider secrets off the browser.
- Use Supabase for authentication and PostgreSQL.
- Enforce teacher/student access in the database with Row Level Security (RLS).
- Keep generated materials as drafts until a teacher approves them.
- Avoid unnecessary paid services and infrastructure.

## 2. Recommended stack

| Layer | Technology | Purpose |
|---|---|---|
| Frontend | React + TypeScript + Vite | Single-page web application |
| UI styling | Existing CSS or Tailwind CSS | Responsive interface; do not add both without need |
| Backend/data | Supabase | PostgreSQL database, Auth, RLS and optional Storage |
| Server functions | Supabase Edge Functions | Secure AI requests and scheduled operations |
| AI provider | OpenRouter, if selected | One server-side gateway to an LLM |
| PDF | `@react-pdf/renderer` or jsPDF | Optional PDF export |
| Hosting | Vercel or Supabase hosting-compatible static deployment | Serve the Vite build |
| Source control | GitHub | Version history and collaboration |

This stack matches the supplied research recommendation: React/Vite, Supabase, one LLM provider through a server-side function, optional PDF generation and Vercel hosting. fileciteturn0file1L97-L118

## 3. Frontend

Suggested structure:

```text
src/
  app/
    App.tsx
    routes.tsx
    providers/
  components/
    layout/
    forms/
    feedback/
    materials/
    quizzes/
  features/
    auth/
    classes/
    lesson-planner/
    lesson-continuation/
    quiz-studio/
    student/
    analytics/
  lib/
    supabase.ts
    api.ts
    validation.ts
  types/
  styles/
```

Frontend responsibilities:
- Render teacher/student views.
- Validate form fields before requests.
- Call Supabase Auth and database APIs.
- Call Edge Functions for AI operations.
- Display editable drafts and approval states.
- Never contain OpenRouter private keys or service-role credentials.

## 4. Backend

Use Supabase as the primary backend:
- Supabase Auth handles user identity.
- PostgreSQL stores profiles, classes, memberships, materials, quizzes and attempts.
- RLS policies restrict every query by role and class membership.
- Edge Functions handle privileged server-side work, especially AI provider calls.
- Storage is optional for exported PDFs or uploaded attachments.

Do not create a separate Node/Express server unless a concrete requirement appears that Supabase cannot meet.

## 5. Database

Use PostgreSQL tables described in `10_DATABASE_SCHEMA.md`. Main entities:
- profiles
- classes
- class_members
- lesson_packs
- lesson_sections
- learning_materials
- quizzes
- quiz_forms
- questions
- quiz_assignments
- quiz_attempts
- quiz_answers
- assignments (optional)
- notifications (optional)
- lesson_sessions / continuation_plans

Use UUID primary keys. Use foreign keys to preserve relationships. Store timestamps in UTC and render in the user's local timezone.

## 6. Authentication and authorization

- Supabase Auth supports email/password or magic-link sign-in.
- After sign-in, load the profile role.
- Role is not trusted from client input; policies check the stored profile.
- Teacher access is limited to classes they own or are explicitly assigned to.
- Student access is limited to classes where they have active membership.
- Student resource queries must filter to `status = 'published'`.
- Never expose the Supabase service-role key in the frontend.

For the hackathon, a clearly labelled demo login may be used, but it must not bypass database permissions in a way that could be mistaken for production security.

## 7. AI provider and secure calls

If OpenRouter is selected:
- Store `OPENROUTER_API_KEY` as an Edge Function secret.
- Frontend calls the Edge Function using the authenticated Supabase session.
- Function verifies the user's identity and role.
- Function validates inputs and applies rate/size limits.
- Function sends only necessary teaching context to OpenRouter.
- Function validates the model response before saving a draft.
- Return structured JSON, not raw untrusted HTML.

Never:
- Put the key in `VITE_*` variables.
- Commit keys to Git.
- send student personal information to the model.
- let the model set approval or publication status.

## 8. API calls

Frontend-to-Supabase:
- Auth sign-in/sign-out.
- Read/update profile.
- Create/list classes.
- Join by class code.
- Read class membership and approved resources.
- Save teacher edits and approval state.
- Create quiz assignments and attempts.

Frontend-to-Edge-Function:
- `generate-lesson-pack`
- `generate-quiz-forms`
- `research-assistant` (optional)
- `create-due-reminders` (optional scheduled task)

## 9. PDF generation

Optional, implement last.
- Generate PDF in the browser from the approved content already displayed.
- Use `@react-pdf/renderer` or jsPDF.
- Include a clear document title and class/topic metadata.
- If server-side export is later required, use a server function.
- Do not create a separate paid PDF service.

## 10. Hosting and deployment

- Build Vite output with `npm run build`.
- Deploy static frontend to Vercel.
- Configure Supabase URL and anon/public key as frontend environment variables.
- Configure OpenRouter key only in Supabase Edge Function secrets.
- Set production redirect URLs in Supabase Auth.
- Do not commit `.env` files.
- Test deployed app using teacher and student accounts.

## 11. Security requirements

- RLS enabled on all tables containing user/class/student data.
- Teacher can access only owned/assigned classes.
- Student can access only joined classes and published materials.
- Student can read only their own attempts and results.
- Teacher can read attempts only for quizzes assigned to their classes.
- Validate class join codes server-side or through a secure database function.
- Avoid sequential or guessable class codes.
- Use parameterized database operations through Supabase SDK.
- Validate AI response JSON server-side.
- Sanitize any rich text rendered in the browser.
- Keep secrets in server-side environment variables.
- Use demo data rather than real student personal information.

## 12. Data flow

1. User signs in with Supabase Auth.
2. Frontend receives a session token.
3. User opens a class page.
4. Supabase checks RLS using the authenticated identity.
5. Teacher submits lesson inputs.
6. Frontend calls the Edge Function with the session token.
7. Edge Function verifies teacher and class ownership.
8. Edge Function calls OpenRouter and validates structured output.
9. Draft is stored in PostgreSQL.
10. Teacher edits and approves the draft.
11. Publishing updates status.
12. Student queries resources; RLS returns only published resources in joined classes.

## 13. Mermaid architecture diagram

```mermaid
flowchart TD
    U[Teacher or Student] --> WEB[React + TypeScript + Vite]
    WEB --> AUTH[Supabase Auth]
    WEB --> DB[(Supabase PostgreSQL)]
    DB --> RLS[Row Level Security]
    WEB --> EF[Supabase Edge Functions]
    EF --> CHECK[Verify session, role and class access]
    CHECK --> AI[OpenRouter LLM API]
    AI --> VALID[Validate JSON response]
    VALID --> DB
    DB --> WEB
    WEB --> PDF[Optional browser PDF export]
    EF --> REM[Optional scheduled reminder function]
```

## 14. Failure and fallback design

- AI provider unavailable: preserve form inputs and show retry.
- Invalid AI JSON: reject it; do not save as a valid draft.
- Supabase unavailable: show a clear connection error; do not pretend a save succeeded.
- No AI key configured: use a clearly labelled sample pack only for demo.
- RLS denies access: show “You do not have access” and do not retry with elevated credentials from the browser.
- PDF generation fails: allow the teacher to continue using the saved approved content.
