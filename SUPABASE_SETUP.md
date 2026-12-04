# Edumate AI — Supabase Setup Guide

This guide walks through finishing your Supabase database setup with the fewest possible manual steps.

---

## 1. Current Migration Status

- **`supabase/migrations/001_initial_schema.sql`** — Already executed (`Success. No rows returned`). **Do NOT re-run this file.**
- **`supabase/migrations/002_complete_setup.sql`** — **Execute this single file next** to add all remaining tables, auth/role hardening, storage buckets, AI assistant tables, attendance, announcements, and analytics views.
- **`supabase/verify_database.sql`** — Read-only verification script to confirm every table, column, foreign key, index, RLS policy, function, and storage bucket.
- **`supabase/seed_sample_data.sql`** — Optional demo data for dev/testing only (do not run in production).

---

## 2. Step-by-Step SQL Execution (No CLI Required)

1. Open your Supabase Dashboard -> **SQL Editor** -> **New query**.
2. Open [`supabase/migrations/002_complete_setup.sql`](./supabase/migrations/002_complete_setup.sql), copy its entire contents (`Ctrl+A`, `Ctrl+C`), paste into the SQL Editor, and click **Run**.
   - Expected result: **`Success. No rows returned`** (all additions are wrapped in `BEGIN; ... COMMIT;` and use `IF NOT EXISTS` / `CREATE OR REPLACE` so existing tables and data are untouched).
   - *Note on Storage Policies:* If the query logs a `NOTICE` saying `Insufficient privilege to create storage.objects policies in SQL Editor`, the 4 private buckets were still created, and you can add the storage policies in **Dashboard -> Storage -> Policies** (or run them as the project owner).
3. Open another **New query**, paste [`supabase/verify_database.sql`](./supabase/verify_database.sql), and click **Run**.
   - Check the result tabs:
     - **Query 1 (`pg_tables`):** Every `public` table shows `rls_enabled = true`.
     - **Query 5 (`pg_policies`):** Policies exist for all tables (and `teacher_invites` intentionally has zero client policies).
     - **Query 6 (`pg_proc`):** `SECURITY DEFINER` functions show `search_path=public` (or `public, extensions` for `redeem_teacher_invite`).
     - **Query 7 (`storage.buckets`):** All 4 buckets (`profile-images`, `learning-materials`, `worksheets-pdfs`, `teacher-resources`) show `public = false`.
4. *(Optional, dev/testing only)* Open a **New query**, paste [`supabase/seed_sample_data.sql`](./supabase/seed_sample_data.sql), and click **Run** to populate 1 demo teacher, 1 class (`BIO10A7K`), 2 sample students, 1 lesson pack, materials, and a 3-form quiz.

---

## 3. Supabase Dashboard Authentication Settings

Configure these in your Supabase Dashboard before connecting the frontend:

1. **Email Auth (`Authentication -> Providers -> Email`):**
   - Ensure **Email** provider is enabled.
   - Enable **Confirm email** for production (or disable during local hackathon testing if you want instant sign-in without checking an inbox).
2. **Redirect URLs (`Authentication -> URL Configuration`):**
   - Set **Site URL** to `http://localhost:5173` (update to your Vercel URL when deploying).
   - Add `http://localhost:5173/**` (and your production `https://your-app.vercel.app/**`) under **Redirect URLs** so email verification and **Password Reset** (`supabase.auth.resetPasswordForEmail`) work reliably.
3. **Secure Teacher Registration (Zero Self-Promotion):**
   - Anyone signing up from the frontend automatically receives `role = 'student'`. Passing `role: 'teacher'` from browser signup metadata is **ignored** by `public.handle_new_user()`.
   - To make a user a teacher safely:
     - **Option A (SQL Editor for your test teacher account):**
       ```sql
       UPDATE public.profiles
       SET role = 'teacher'
       WHERE id = '<paste-auth-user-uuid>';
       ```
     - **Option B (Invite Code Flow for MVP onboarding):** Insert a SHA-256 hashed invite code in SQL Editor:
       ```sql
       INSERT INTO public.teacher_invites (code_hash, description, max_uses)
       VALUES (
         encode(digest(convert_to('YOUR_SECRET_INVITE_CODE', 'UTF8'), 'sha256'), 'hex'),
         'Pilot teacher onboarding',
         5
       );
       ```
       Then an authenticated user calls `supabase.rpc('redeem_teacher_invite', { p_invite_code: 'YOUR_SECRET_INVITE_CODE' })` to upgrade securely.
     - **Option C (Server-side Edge Function):** Create teacher accounts with `supabase.auth.admin.createUser({ ..., app_metadata: { role: 'teacher' } })` using `SUPABASE_SERVICE_ROLE_KEY` on the server only.

---

## 4. Connecting Your Frontend Application

1. Copy [`.env.example`](./.env.example) to `.env.local`.
2. In your Supabase Dashboard, go to **Project Settings -> API** and copy **only these two values**:
   - **Project URL** -> `VITE_SUPABASE_URL`
   - **Publishable / `anon` public key** -> `VITE_SUPABASE_ANON_KEY`
3. **Security Rule — NEVER put secrets in frontend code or `.env.local`:**
   - Do **not** expose `SUPABASE_SERVICE_ROLE_KEY`, your database password, or `OPENROUTER_API_KEY` in `VITE_*` variables or browser files.
   - Store `OPENROUTER_API_KEY` and `SUPABASE_SERVICE_ROLE_KEY` exclusively in **Supabase Edge Functions -> Secrets**.

### Files Prepared for Frontend Integration
- [`.env.example`](./.env.example) — Public frontend environment template
- [`src/lib/supabase.ts`](./src/lib/supabase.ts) — Typed Supabase browser client (`createClient<Database>`)
- [`src/types/database.ts`](./src/types/database.ts) — Full TypeScript definitions for tables, views, and RPC functions
- [`src/vite-env.d.ts`](./src/vite-env.d.ts) — Vite `import.meta.env` TypeScript reference
