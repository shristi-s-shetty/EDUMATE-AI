-- ============================================================================
-- Edumate AI — Complete Database Setup & Incremental Migration
-- File: supabase/migrations/002_complete_setup.sql
--
-- Prerequisites:
--   * Run AFTER supabase/migrations/001_initial_schema.sql has been executed.
--   * Do NOT re-run 001_initial_schema.sql.
--
-- Scope (adds only missing objects required by the full-stack application):
--   1. Missing columns and updated_at triggers on existing tables from 001
--   2. Missing domain tables:
--        - public.materials
--        - public.announcements
--        - public.attendance_records
--        - public.quiz_visibility_events
--        - public.ai_conversations
--        - public.ai_messages
--        - public.teacher_invites
--   3. Indexes, triggers, and strict Row Level Security (RLS) policies
--   4. Hardened handle_new_user() + RPC functions:
--        - public.redeem_teacher_invite(text)
--        - public.record_visibility_warning(uuid, text)
--        - public.create_continuation_plan_from_session(uuid, date, integer)
--        - public.mark_notification_read(uuid)
--        - public.mark_all_notifications_read()
--   5. Performance view:
--        - public.teacher_quiz_performance (security_invoker = true)
--   6. Private Storage buckets & storage.objects RLS policies
--   7. Supabase Realtime publication for announcements
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. Incremental Columns & Triggers on Existing 001 Tables
-- ----------------------------------------------------------------------------

-- 1.1 profiles: optional avatar image path/URL
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS avatar_url text;

-- 1.2 class_members: updated_at audit timestamp
ALTER TABLE public.class_members
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

DROP TRIGGER IF EXISTS trg_class_members_updated_at ON public.class_members;
CREATE TRIGGER trg_class_members_updated_at
  BEFORE UPDATE ON public.class_members
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 1.3 lesson_packs: track cumulative completed minutes for continuation rollovers
ALTER TABLE public.lesson_packs
  ADD COLUMN IF NOT EXISTS completed_duration_minutes integer NOT NULL DEFAULT 0;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'chk_lesson_packs_completed_duration_nonneg'
      AND conrelid = 'public.lesson_packs'::regclass
  ) THEN
    ALTER TABLE public.lesson_packs
      ADD CONSTRAINT chk_lesson_packs_completed_duration_nonneg
      CHECK (completed_duration_minutes >= 0);
  END IF;
END $$;

-- 1.4 lesson_sessions: updated_at audit timestamp
ALTER TABLE public.lesson_sessions
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

DROP TRIGGER IF EXISTS trg_lesson_sessions_updated_at ON public.lesson_sessions;
CREATE TRIGGER trg_lesson_sessions_updated_at
  BEFORE UPDATE ON public.lesson_sessions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 1.5 quizzes: optional scheduled opening time
ALTER TABLE public.quizzes
  ADD COLUMN IF NOT EXISTS opens_at timestamptz;

-- 1.6 quiz_attempts: updated_at audit timestamp
ALTER TABLE public.quiz_attempts
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

DROP TRIGGER IF EXISTS trg_quiz_attempts_updated_at ON public.quiz_attempts;
CREATE TRIGGER trg_quiz_attempts_updated_at
  BEFORE UPDATE ON public.quiz_attempts
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 1.7 notifications: updated_at audit timestamp
ALTER TABLE public.notifications
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

DROP TRIGGER IF EXISTS trg_notifications_updated_at ON public.notifications;
CREATE TRIGGER trg_notifications_updated_at
  BEFORE UPDATE ON public.notifications
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 2. Missing Domain Tables
-- ----------------------------------------------------------------------------

-- 2.1 materials: Differentiated notes, worksheets, slides, handouts, and PDFs
CREATE TABLE IF NOT EXISTS public.materials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  lesson_pack_id uuid REFERENCES public.lesson_packs(id) ON DELETE SET NULL,
  teacher_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(trim(title)) >= 1),
  description text,
  material_type text NOT NULL DEFAULT 'worksheet'
    CHECK (material_type IN ('worksheet', 'pdf', 'slides', 'notes', 'handout', 'other')),
  tier text NOT NULL DEFAULT 'all'
    CHECK (tier IN ('all', 'support', 'core', 'challenge')),
  storage_bucket text
    CHECK (storage_bucket IS NULL OR storage_bucket IN ('learning-materials', 'worksheets-pdfs', 'teacher-resources')),
  storage_path text,
  mime_type text,
  file_size_bytes bigint CHECK (file_size_bytes IS NULL OR file_size_bytes >= 0),
  content_text text,
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'approved', 'published', 'archived')),
  approved_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  approved_at timestamptz,
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_materials_storage_pair
    CHECK (
      (storage_bucket IS NULL AND storage_path IS NULL)
      OR (storage_bucket IS NOT NULL AND storage_path IS NOT NULL AND char_length(trim(storage_path)) >= 1)
    )
);

-- 2.2 announcements: Teacher announcements to enrolled students
CREATE TABLE IF NOT EXISTS public.announcements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  teacher_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(trim(title)) >= 1),
  body text NOT NULL CHECK (char_length(trim(body)) >= 1),
  is_pinned boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'published'
    CHECK (status IN ('draft', 'published', 'archived')),
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 2.3 attendance_records: Per-class student attendance linked optionally to a lesson session
CREATE TABLE IF NOT EXISTS public.attendance_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  teacher_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  lesson_session_id uuid REFERENCES public.lesson_sessions(id) ON DELETE SET NULL,
  attendance_date date NOT NULL,
  status text NOT NULL CHECK (status IN ('present', 'absent', 'late', 'excused')),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_attendance_class_student_date UNIQUE (class_id, student_id, attendance_date)
);

-- 2.4 quiz_visibility_events: Audit log for browser tab-switch / blur / fullscreen exit signals
CREATE TABLE IF NOT EXISTS public.quiz_visibility_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  attempt_id uuid NOT NULL REFERENCES public.quiz_attempts(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  event_type text NOT NULL CHECK (event_type IN ('visibility_hidden', 'window_blur', 'fullscreen_exit')),
  occurred_at timestamptz NOT NULL DEFAULT now()
);

-- 2.5 ai_conversations: Right-side Edumate AI Assistant / Research chat threads
CREATE TABLE IF NOT EXISTS public.ai_conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  user_role text NOT NULL CHECK (user_role IN ('teacher', 'student')),
  class_id uuid REFERENCES public.classes(id) ON DELETE SET NULL,
  lesson_pack_id uuid REFERENCES public.lesson_packs(id) ON DELETE SET NULL,
  context_type text NOT NULL DEFAULT 'general'
    CHECK (context_type IN ('general', 'lesson_planner', 'research', 'study_help', 'quiz_prep')),
  title text NOT NULL DEFAULT 'Edumate Assistant Chat' CHECK (char_length(trim(title)) >= 1),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 2.6 ai_messages: Messages within an AI conversation (with optional grounded sources)
CREATE TABLE IF NOT EXISTS public.ai_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES public.ai_conversations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  sender_role text NOT NULL CHECK (sender_role IN ('user', 'assistant', 'system')),
  content text NOT NULL CHECK (char_length(trim(content)) >= 1),
  sources jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(sources) = 'array'),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 2.7 teacher_invites: Hashed invite codes for controlled teacher account promotion
-- NOTE: Client RLS has zero policies; accessed strictly via redeem_teacher_invite() or service_role.
CREATE TABLE IF NOT EXISTS public.teacher_invites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code_hash text NOT NULL UNIQUE CHECK (char_length(trim(code_hash)) >= 32),
  description text,
  max_uses integer NOT NULL DEFAULT 1 CHECK (max_uses > 0),
  uses_count integer NOT NULL DEFAULT 0 CHECK (uses_count >= 0 AND uses_count <= max_uses),
  expires_at timestamptz,
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 3. Indexes for New Tables & Columns
-- ----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_quizzes_opens_at
  ON public.quizzes(opens_at) WHERE opens_at IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_materials_class_status_tier
  ON public.materials(class_id, status, tier, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_materials_teacher_id
  ON public.materials(teacher_id);
CREATE INDEX IF NOT EXISTS idx_materials_lesson_pack_id
  ON public.materials(lesson_pack_id) WHERE lesson_pack_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_materials_storage_lookup
  ON public.materials(storage_bucket, storage_path)
  WHERE storage_bucket IS NOT NULL AND storage_path IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_announcements_class_status_pinned
  ON public.announcements(class_id, status, is_pinned DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_announcements_teacher_id
  ON public.announcements(teacher_id);

CREATE INDEX IF NOT EXISTS idx_attendance_class_date
  ON public.attendance_records(class_id, attendance_date DESC);
CREATE INDEX IF NOT EXISTS idx_attendance_student_date
  ON public.attendance_records(student_id, attendance_date DESC);
CREATE INDEX IF NOT EXISTS idx_attendance_lesson_session
  ON public.attendance_records(lesson_session_id) WHERE lesson_session_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_quiz_visibility_events_attempt
  ON public.quiz_visibility_events(attempt_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_quiz_visibility_events_student
  ON public.quiz_visibility_events(student_id, occurred_at DESC);

CREATE INDEX IF NOT EXISTS idx_ai_conversations_user_updated
  ON public.ai_conversations(user_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_ai_conversations_class_id
  ON public.ai_conversations(class_id) WHERE class_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_ai_messages_conversation_created
  ON public.ai_messages(conversation_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_ai_messages_user_id
  ON public.ai_messages(user_id);

-- ----------------------------------------------------------------------------
-- 4. Updated-at & Lifecycle Triggers on New Tables
-- ----------------------------------------------------------------------------
DROP TRIGGER IF EXISTS trg_materials_updated_at ON public.materials;
CREATE TRIGGER trg_materials_updated_at
  BEFORE UPDATE ON public.materials
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_announcements_updated_at ON public.announcements;
CREATE TRIGGER trg_announcements_updated_at
  BEFORE UPDATE ON public.announcements
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_attendance_records_updated_at ON public.attendance_records;
CREATE TRIGGER trg_attendance_records_updated_at
  BEFORE UPDATE ON public.attendance_records
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_ai_conversations_updated_at ON public.ai_conversations;
CREATE TRIGGER trg_ai_conversations_updated_at
  BEFORE UPDATE ON public.ai_conversations
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_teacher_invites_updated_at ON public.teacher_invites;
CREATE TRIGGER trg_teacher_invites_updated_at
  BEFORE UPDATE ON public.teacher_invites
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 4.1 Enforce materials approval-before-publish workflow and re-approval on edits
CREATE OR REPLACE FUNCTION public.enforce_material_lifecycle()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_content_changed boolean := false;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status = 'published' THEN
      RAISE EXCEPTION 'Material must be created as draft and explicitly approved before publishing';
    END IF;
    IF NEW.status = 'approved' THEN
      NEW.approved_by := COALESCE(NEW.approved_by, auth.uid());
      NEW.approved_at := COALESCE(NEW.approved_at, now());
    END IF;
    RETURN NEW;
  END IF;

  v_content_changed := (
    NEW.title IS DISTINCT FROM OLD.title
    OR NEW.description IS DISTINCT FROM OLD.description
    OR NEW.material_type IS DISTINCT FROM OLD.material_type
    OR NEW.tier IS DISTINCT FROM OLD.tier
    OR NEW.storage_bucket IS DISTINCT FROM OLD.storage_bucket
    OR NEW.storage_path IS DISTINCT FROM OLD.storage_path
    OR NEW.content_text IS DISTINCT FROM OLD.content_text
  );

  IF v_content_changed AND OLD.status IN ('approved', 'published') AND NEW.status <> 'archived' THEN
    NEW.status := 'draft';
    NEW.approved_by := NULL;
    NEW.approved_at := NULL;
    NEW.published_at := NULL;
    RETURN NEW;
  END IF;

  IF NEW.status = 'approved' AND OLD.status IS DISTINCT FROM 'approved' THEN
    NEW.approved_by := COALESCE(NEW.approved_by, auth.uid());
    NEW.approved_at := COALESCE(NEW.approved_at, now());
  ELSIF NEW.status = 'published' AND OLD.status IS DISTINCT FROM 'published' THEN
    IF OLD.status <> 'approved' AND (NEW.approved_by IS NULL OR NEW.approved_at IS NULL) THEN
      RAISE EXCEPTION 'Material must be approved before publishing';
    END IF;
    NEW.published_at := COALESCE(NEW.published_at, now());
  ELSIF NEW.status = 'draft' THEN
    NEW.approved_by := NULL;
    NEW.approved_at := NULL;
    NEW.published_at := NULL;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_materials_lifecycle ON public.materials;
CREATE TRIGGER trg_materials_lifecycle
  BEFORE INSERT OR UPDATE ON public.materials
  FOR EACH ROW EXECUTE FUNCTION public.enforce_material_lifecycle();

-- 4.2 Auto-stamp announcements.published_at when published
CREATE OR REPLACE FUNCTION public.set_announcement_published_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.status = 'published' AND NEW.published_at IS NULL THEN
    NEW.published_at := now();
  ELSIF NEW.status = 'draft' THEN
    NEW.published_at := NULL;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_announcements_published_at ON public.announcements;
CREATE TRIGGER trg_announcements_published_at
  BEFORE INSERT OR UPDATE ON public.announcements
  FOR EACH ROW EXECUTE FUNCTION public.set_announcement_published_at();

-- 4.3 Bump ai_conversations.updated_at when a message is inserted
CREATE OR REPLACE FUNCTION public.touch_ai_conversation_on_message()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  UPDATE public.ai_conversations
  SET updated_at = now()
  WHERE id = NEW.conversation_id;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_ai_messages_touch_conversation ON public.ai_messages;
CREATE TRIGGER trg_ai_messages_touch_conversation
  AFTER INSERT ON public.ai_messages
  FOR EACH ROW EXECUTE FUNCTION public.touch_ai_conversation_on_message();

-- ----------------------------------------------------------------------------
-- 5. Row Level Security (RLS) Policies for New Tables
-- ----------------------------------------------------------------------------
ALTER TABLE public.materials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quiz_visibility_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.teacher_invites ENABLE ROW LEVEL SECURITY;

-- 5.1 materials
DROP POLICY IF EXISTS materials_all_teacher ON public.materials;
CREATE POLICY materials_all_teacher
  ON public.materials FOR ALL TO authenticated
  USING (teacher_id = (SELECT auth.uid()) AND public.is_teacher_of_class(class_id))
  WITH CHECK (teacher_id = (SELECT auth.uid()) AND public.is_teacher_of_class(class_id));

DROP POLICY IF EXISTS materials_select_student ON public.materials;
CREATE POLICY materials_select_student
  ON public.materials FOR SELECT TO authenticated
  USING (status = 'published' AND public.is_member_of_class(class_id));

-- 5.2 announcements
DROP POLICY IF EXISTS announcements_all_teacher ON public.announcements;
CREATE POLICY announcements_all_teacher
  ON public.announcements FOR ALL TO authenticated
  USING (teacher_id = (SELECT auth.uid()) AND public.is_teacher_of_class(class_id))
  WITH CHECK (teacher_id = (SELECT auth.uid()) AND public.is_teacher_of_class(class_id));

DROP POLICY IF EXISTS announcements_select_student ON public.announcements;
CREATE POLICY announcements_select_student
  ON public.announcements FOR SELECT TO authenticated
  USING (status = 'published' AND public.is_member_of_class(class_id));

-- 5.3 attendance_records
DROP POLICY IF EXISTS attendance_all_teacher ON public.attendance_records;
CREATE POLICY attendance_all_teacher
  ON public.attendance_records FOR ALL TO authenticated
  USING (teacher_id = (SELECT auth.uid()) AND public.is_teacher_of_class(class_id))
  WITH CHECK (teacher_id = (SELECT auth.uid()) AND public.is_teacher_of_class(class_id));

DROP POLICY IF EXISTS attendance_select_student ON public.attendance_records;
CREATE POLICY attendance_select_student
  ON public.attendance_records FOR SELECT TO authenticated
  USING (student_id = (SELECT auth.uid()) AND public.is_member_of_class(class_id));

-- 5.4 quiz_visibility_events
DROP POLICY IF EXISTS quiz_visibility_events_select_teacher ON public.quiz_visibility_events;
CREATE POLICY quiz_visibility_events_select_teacher
  ON public.quiz_visibility_events FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.quiz_attempts att
      JOIN public.quiz_assignments qa ON qa.id = att.quiz_assignment_id
      JOIN public.quizzes q ON q.id = qa.quiz_id
      WHERE att.id = quiz_visibility_events.attempt_id
        AND q.teacher_id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS quiz_visibility_events_select_student ON public.quiz_visibility_events;
CREATE POLICY quiz_visibility_events_select_student
  ON public.quiz_visibility_events FOR SELECT TO authenticated
  USING (student_id = (SELECT auth.uid()));

-- 5.5 ai_conversations
DROP POLICY IF EXISTS ai_conversations_all_owner ON public.ai_conversations;
CREATE POLICY ai_conversations_all_owner
  ON public.ai_conversations FOR ALL TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

-- 5.6 ai_messages
DROP POLICY IF EXISTS ai_messages_all_owner ON public.ai_messages;
CREATE POLICY ai_messages_all_owner
  ON public.ai_messages FOR ALL TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.ai_conversations conv
      WHERE conv.id = ai_messages.conversation_id
        AND conv.user_id = (SELECT auth.uid())
    )
  )
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.ai_conversations conv
      WHERE conv.id = ai_messages.conversation_id
        AND conv.user_id = (SELECT auth.uid())
    )
  );

-- 5.7 teacher_invites: Intentionally has NO client RLS policies (RLS enabled => deny-all to anon/authenticated)

-- ----------------------------------------------------------------------------
-- 6. Hardened Auth Trigger & Production RPC Functions (SECURITY DEFINER)
-- ----------------------------------------------------------------------------

-- 6.1 Harden handle_new_user(): ALWAYS default new self-signups to 'student'
--     so users cannot self-promote to 'teacher' via client signup metadata.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_display_name text := COALESCE(
    NULLIF(trim(NEW.raw_user_meta_data ->> 'display_name'), ''),
    NULLIF(trim(NEW.raw_user_meta_data ->> 'full_name'), ''),
    split_part(COALESCE(NEW.email, 'User'), '@', 1)
  );
BEGIN
  INSERT INTO public.profiles (id, display_name, role)
  VALUES (NEW.id, v_display_name, 'student')
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

-- 6.2 Redeem a SHA-256 hashed teacher invite code to upgrade an authenticated user to 'teacher'
CREATE OR REPLACE FUNCTION public.redeem_teacher_invite(p_invite_code text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_code text := trim(COALESCE(p_invite_code, ''));
  v_hash text;
  v_invite public.teacher_invites%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF char_length(v_code) < 4 THEN
    RAISE EXCEPTION 'Invalid teacher invite code';
  END IF;

  v_hash := encode(digest(convert_to(v_code, 'UTF8'), 'sha256'), 'hex');

  SELECT * INTO v_invite
  FROM public.teacher_invites ti
  WHERE ti.code_hash = v_hash
    AND ti.is_active = true
    AND (ti.expires_at IS NULL OR ti.expires_at > now())
    AND ti.uses_count < ti.max_uses
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Teacher invite code is invalid, expired, or exhausted';
  END IF;

  UPDATE public.teacher_invites
  SET uses_count = uses_count + 1,
      is_active = CASE WHEN uses_count + 1 >= max_uses THEN false ELSE is_active END
  WHERE id = v_invite.id;

  UPDATE public.profiles
  SET role = 'teacher'
  WHERE id = v_uid;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'User profile not found';
  END IF;

  RETURN true;
END;
$$;

-- 6.3 Replace 1-arg record_visibility_warning from 001 with 2-arg version (with default)
--     so both 1-arg and 2-arg RPC calls log into quiz_visibility_events cleanly.
DROP FUNCTION IF EXISTS public.record_visibility_warning(uuid);

CREATE OR REPLACE FUNCTION public.record_visibility_warning(
  p_attempt_id uuid,
  p_event_type text DEFAULT 'visibility_hidden'
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_event text := COALESCE(NULLIF(trim(p_event_type), ''), 'visibility_hidden');
  v_new_count integer;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF v_event NOT IN ('visibility_hidden', 'window_blur', 'fullscreen_exit') THEN
    RAISE EXCEPTION 'Invalid visibility event type: %', v_event;
  END IF;

  UPDATE public.quiz_attempts
  SET visibility_warning_count = visibility_warning_count + 1
  WHERE id = p_attempt_id
    AND student_id = v_uid
    AND status = 'in_progress'
  RETURNING visibility_warning_count INTO v_new_count;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Active attempt not found';
  END IF;

  INSERT INTO public.quiz_visibility_events (attempt_id, student_id, event_type, occurred_at)
  VALUES (p_attempt_id, v_uid, v_event, now());

  RETURN v_new_count;
END;
$$;

-- 6.4 Deterministically create a draft continuation_plan from a lesson_session
CREATE OR REPLACE FUNCTION public.create_continuation_plan_from_session(
  p_session_id uuid,
  p_next_session_date date,
  p_available_minutes integer
)
RETURNS public.continuation_plans
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_session public.lesson_sessions%ROWTYPE;
  v_remaining integer;
  v_allocated integer;
  v_overflow boolean;
  v_schedule jsonb := '[]'::jsonb;
  v_rec record;
  v_created public.continuation_plans%ROWTYPE;
BEGIN
  IF v_uid IS NULL OR NOT public.is_teacher() THEN
    RAISE EXCEPTION 'Only authenticated teachers can create continuation plans';
  END IF;

  IF p_available_minutes IS NULL OR p_available_minutes <= 0 THEN
    RAISE EXCEPTION 'Available minutes for the next session must be greater than zero';
  END IF;

  SELECT * INTO v_session
  FROM public.lesson_sessions ls
  WHERE ls.id = p_session_id
    AND ls.teacher_id = v_uid;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Lesson session not found or access denied';
  END IF;

  v_remaining := p_available_minutes;

  FOR v_rec IN
    SELECT
      sec.id AS lesson_section_id,
      sec.title,
      sec.sequence_no,
      sec.planned_minutes
    FROM public.lesson_session_sections lss
    JOIN public.lesson_sections sec ON sec.id = lss.lesson_section_id
    WHERE lss.lesson_session_id = v_session.id
      AND lss.completion_status = 'unfinished'
    ORDER BY sec.sequence_no ASC
  LOOP
    IF v_remaining >= v_rec.planned_minutes THEN
      v_allocated := v_rec.planned_minutes;
      v_remaining := v_remaining - v_allocated;
      v_overflow := false;
    ELSIF v_remaining > 0 THEN
      v_allocated := v_remaining;
      v_remaining := 0;
      v_overflow := true;
    ELSE
      v_allocated := 0;
      v_overflow := true;
    END IF;

    v_schedule := v_schedule || jsonb_build_array(
      jsonb_build_object(
        'lesson_section_id', v_rec.lesson_section_id,
        'title', v_rec.title,
        'sequence_no', v_rec.sequence_no,
        'planned_minutes', v_rec.planned_minutes,
        'allocated_minutes', v_allocated,
        'overflow', v_overflow
      )
    );
  END LOOP;

  INSERT INTO public.continuation_plans (
    lesson_pack_id,
    teacher_id,
    source_session_id,
    next_session_date,
    available_minutes,
    schedule,
    status
  )
  VALUES (
    v_session.lesson_pack_id,
    v_uid,
    v_session.id,
    p_next_session_date,
    p_available_minutes,
    v_schedule,
    'draft'
  )
  RETURNING * INTO v_created;

  RETURN v_created;
END;
$$;

-- 6.5 Mark one notification as read
CREATE OR REPLACE FUNCTION public.mark_notification_read(p_notification_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  UPDATE public.notifications
  SET read_at = COALESCE(read_at, now())
  WHERE id = p_notification_id
    AND user_id = v_uid;

  RETURN FOUND;
END;
$$;

-- 6.6 Mark all unread notifications for the signed-in user as read
CREATE OR REPLACE FUNCTION public.mark_all_notifications_read()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_count integer := 0;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  UPDATE public.notifications
  SET read_at = now()
  WHERE user_id = v_uid
    AND read_at IS NULL;

  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

-- Restrict RPC grants to authenticated users
REVOKE ALL ON FUNCTION public.redeem_teacher_invite(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.redeem_teacher_invite(text) TO authenticated;

REVOKE ALL ON FUNCTION public.record_visibility_warning(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_visibility_warning(uuid, text) TO authenticated;

REVOKE ALL ON FUNCTION public.create_continuation_plan_from_session(uuid, date, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_continuation_plan_from_session(uuid, date, integer) TO authenticated;

REVOKE ALL ON FUNCTION public.mark_notification_read(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.mark_notification_read(uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.mark_all_notifications_read() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.mark_all_notifications_read() TO authenticated;

-- ----------------------------------------------------------------------------
-- 7. Analytics View (Respects Caller RLS via security_invoker = true)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE VIEW public.teacher_quiz_performance
WITH (security_invoker = true)
AS
SELECT
  q.id AS quiz_id,
  q.class_id,
  q.teacher_id,
  q.title,
  q.difficulty,
  q.status,
  q.due_at,
  COUNT(att.id)::integer AS total_attempts,
  COUNT(att.id) FILTER (WHERE att.status IN ('submitted', 'graded'))::integer AS submitted_count,
  ROUND(AVG(att.score) FILTER (WHERE att.status IN ('submitted', 'graded')), 2) AS avg_score,
  MIN(att.score) FILTER (WHERE att.status IN ('submitted', 'graded')) AS min_score,
  MAX(att.score) FILTER (WHERE att.status IN ('submitted', 'graded')) AS max_score
FROM public.quizzes q
LEFT JOIN public.quiz_assignments qa ON qa.quiz_id = q.id
LEFT JOIN public.quiz_attempts att ON att.quiz_assignment_id = qa.id
GROUP BY q.id, q.class_id, q.teacher_id, q.title, q.difficulty, q.status, q.due_at;

GRANT SELECT ON public.teacher_quiz_performance TO authenticated;

-- ----------------------------------------------------------------------------
-- 8. Privilege Hardening for New Tables & Supabase Realtime
-- ----------------------------------------------------------------------------
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    IF NOT EXISTS (
      SELECT 1
      FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = 'announcements'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.announcements;
    END IF;
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 9. Private Storage Buckets & RLS Policies
-- ----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  (
    'profile-images',
    'profile-images',
    false,
    5242880,
    ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif']
  ),
  (
    'learning-materials',
    'learning-materials',
    false,
    26214400,
    ARRAY[
      'application/pdf',
      'text/plain',
      'text/markdown',
      'image/png',
      'image/jpeg',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation'
    ]
  ),
  (
    'worksheets-pdfs',
    'worksheets-pdfs',
    false,
    26214400,
    ARRAY['application/pdf']
  ),
  (
    'teacher-resources',
    'teacher-resources',
    false,
    26214400,
    ARRAY[
      'application/pdf',
      'text/plain',
      'text/markdown',
      'image/png',
      'image/jpeg',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation'
    ]
  )
ON CONFLICT (id) DO UPDATE
SET public = false,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

DO $$
BEGIN
  -- profile-images: owner read/write under <user_id>/...
  DROP POLICY IF EXISTS profile_images_owner_all ON storage.objects;
  CREATE POLICY profile_images_owner_all
    ON storage.objects FOR ALL TO authenticated
    USING (
      bucket_id = 'profile-images'
      AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
    )
    WITH CHECK (
      bucket_id = 'profile-images'
      AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
    );

  -- teacher-resources: teacher-only under <teacher_id>/...
  DROP POLICY IF EXISTS teacher_resources_owner_all ON storage.objects;
  CREATE POLICY teacher_resources_owner_all
    ON storage.objects FOR ALL TO authenticated
    USING (
      bucket_id = 'teacher-resources'
      AND public.is_teacher()
      AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
    )
    WITH CHECK (
      bucket_id = 'teacher-resources'
      AND public.is_teacher()
      AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
    );

  -- learning-materials & worksheets-pdfs: owning class teacher manages under <class_id>/...
  DROP POLICY IF EXISTS class_materials_teacher_all ON storage.objects;
  CREATE POLICY class_materials_teacher_all
    ON storage.objects FOR ALL TO authenticated
    USING (
      bucket_id IN ('learning-materials', 'worksheets-pdfs')
      AND EXISTS (
        SELECT 1
        FROM public.classes c
        WHERE c.id::text = (storage.foldername(name))[1]
          AND c.teacher_id = (SELECT auth.uid())
      )
    )
    WITH CHECK (
      bucket_id IN ('learning-materials', 'worksheets-pdfs')
      AND EXISTS (
        SELECT 1
        FROM public.classes c
        WHERE c.id::text = (storage.foldername(name))[1]
          AND c.teacher_id = (SELECT auth.uid())
      )
    );

  -- learning-materials & worksheets-pdfs: enrolled students read ONLY published materials
  DROP POLICY IF EXISTS class_materials_student_select ON storage.objects;
  CREATE POLICY class_materials_student_select
    ON storage.objects FOR SELECT TO authenticated
    USING (
      bucket_id IN ('learning-materials', 'worksheets-pdfs')
      AND EXISTS (
        SELECT 1
        FROM public.materials m
        WHERE m.storage_bucket = storage.objects.bucket_id
          AND m.storage_path = storage.objects.name
          AND m.status = 'published'
          AND public.is_member_of_class(m.class_id)
      )
    );
EXCEPTION
  WHEN insufficient_privilege THEN
    RAISE NOTICE 'Insufficient privilege to create storage.objects policies in SQL Editor; buckets were created and storage policies can be added in Dashboard -> Storage -> Policies.';
END $$;

COMMIT;
