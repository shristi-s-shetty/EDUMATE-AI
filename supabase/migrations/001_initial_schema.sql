-- ============================================================================
-- Edumate AI — Initial Database Schema Migration
-- File: supabase/migrations/001_initial_schema.sql
-- Aligned with:
--   * docs/04_MVP_AND_FEATURES.md
--   * docs/05_FINAL_PROJECT_SPEC.md
--   * docs/08_ARCHITECTURE.md
--   * docs/09_DEVELOPMENT_BRIEF.md
--   * docs/10_DATABASE_SCHEMA.md
--   * docs/11_API_AND_AI_PLAN.md
--
-- Security & Integrity Highlights:
--   * UUID primary keys and UTC timestamptz columns across all tables
--   * Strict Row Level Security (RLS) enabled on all 17 tables
--   * Zero-trust role protection: users cannot self-promote to 'teacher'
--   * Approval-before-publish workflow & automatic re-approval on edits
--   * Answer-key isolation: quiz_forms and question_bank are teacher-only;
--     students fetch sanitized questions and submit via SECURITY DEFINER RPCs
--   * Server-side objective scoring: students cannot modify quiz scores
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 0. Extensions
-- ----------------------------------------------------------------------------
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. Shared Timestamp Trigger Function
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- ----------------------------------------------------------------------------
-- 2. Tables (10_DATABASE_SCHEMA.md)
-- ----------------------------------------------------------------------------

-- 2.1 profiles: One row per authenticated user
CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name text NOT NULL CHECK (char_length(trim(display_name)) >= 1),
  role text NOT NULL DEFAULT 'student' CHECK (role IN ('teacher', 'student')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 2.2 classes: Teacher-owned classes with unique non-guessable join codes
CREATE TABLE public.classes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  teacher_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(trim(name)) >= 1),
  subject text NOT NULL CHECK (char_length(trim(subject)) >= 1),
  education_level text NOT NULL CHECK (char_length(trim(education_level)) >= 1),
  description text,
  join_code text NOT NULL UNIQUE
    CHECK (char_length(join_code) BETWEEN 6 AND 12 AND join_code = upper(join_code)),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 2.3 class_members: Student enrollment joining students to classes
CREATE TABLE public.class_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'removed')),
  joined_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_class_members_class_student UNIQUE (class_id, student_id)
);

-- 2.4 lesson_packs: Generated lesson plans and teacher approval lifecycle
CREATE TABLE public.lesson_packs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  teacher_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  subject text NOT NULL CHECK (char_length(trim(subject)) >= 1),
  topic text NOT NULL CHECK (char_length(trim(topic)) >= 1),
  learning_goals jsonb NOT NULL DEFAULT '[]'::jsonb
    CHECK (jsonb_typeof(learning_goals) = 'array' AND jsonb_array_length(learning_goals) >= 1),
  education_level text NOT NULL CHECK (char_length(trim(education_level)) >= 1),
  ability_context text NOT NULL CHECK (char_length(trim(ability_context)) >= 1),
  planned_duration_minutes integer NOT NULL CHECK (planned_duration_minutes > 0),
  lesson_plan jsonb NOT NULL DEFAULT '{}'::jsonb
    CHECK (jsonb_typeof(lesson_plan) = 'object'),
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'approved', 'published', 'archived')),
  version integer NOT NULL DEFAULT 1 CHECK (version >= 1),
  approved_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  approved_at timestamptz,
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 2.5 lesson_sections: Normalized section records for completion tracking
CREATE TABLE public.lesson_sections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lesson_pack_id uuid NOT NULL REFERENCES public.lesson_packs(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(trim(title)) >= 1),
  description text,
  sequence_no integer NOT NULL CHECK (sequence_no >= 1),
  planned_minutes integer NOT NULL CHECK (planned_minutes > 0),
  is_completed boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_lesson_sections_pack_seq UNIQUE (lesson_pack_id, sequence_no)
);

-- 2.6 differentiated_activities: Three activity tiers (support, core, challenge)
CREATE TABLE public.differentiated_activities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lesson_pack_id uuid NOT NULL REFERENCES public.lesson_packs(id) ON DELETE CASCADE,
  tier text NOT NULL CHECK (tier IN ('support', 'core', 'challenge')),
  learning_goal_refs jsonb NOT NULL DEFAULT '[]'::jsonb
    CHECK (jsonb_typeof(learning_goal_refs) = 'array'),
  content jsonb NOT NULL DEFAULT '{}'::jsonb
    CHECK (jsonb_typeof(content) = 'object'),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_differentiated_activities_pack_tier UNIQUE (lesson_pack_id, tier)
);

-- 2.7 lesson_sessions: Teacher-only records of what happened in a teaching session
CREATE TABLE public.lesson_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lesson_pack_id uuid NOT NULL REFERENCES public.lesson_packs(id) ON DELETE CASCADE,
  teacher_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  session_date date NOT NULL,
  remaining_minutes integer NOT NULL CHECK (remaining_minutes >= 0),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 2.8 lesson_session_sections: Completion status for each section in a session
CREATE TABLE public.lesson_session_sections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lesson_session_id uuid NOT NULL REFERENCES public.lesson_sessions(id) ON DELETE CASCADE,
  lesson_section_id uuid NOT NULL REFERENCES public.lesson_sections(id) ON DELETE CASCADE,
  completion_status text NOT NULL CHECK (completion_status IN ('completed', 'unfinished')),
  CONSTRAINT uq_lesson_session_sections_pair UNIQUE (lesson_session_id, lesson_section_id)
);

-- 2.9 continuation_plans: Next-day schedule derived from unfinished sections
CREATE TABLE public.continuation_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lesson_pack_id uuid NOT NULL REFERENCES public.lesson_packs(id) ON DELETE CASCADE,
  teacher_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  source_session_id uuid NOT NULL REFERENCES public.lesson_sessions(id) ON DELETE CASCADE,
  next_session_date date NOT NULL,
  available_minutes integer NOT NULL CHECK (available_minutes > 0),
  schedule jsonb NOT NULL DEFAULT '[]'::jsonb
    CHECK (jsonb_typeof(schedule) = 'array'),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'approved', 'published')),
  approved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 2.10 question_bank: Reusable teacher-owned questions (teacher-only RLS)
CREATE TABLE public.question_bank (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  teacher_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  subject text NOT NULL CHECK (char_length(trim(subject)) >= 1),
  topic text NOT NULL CHECK (char_length(trim(topic)) >= 1),
  learning_goal text NOT NULL CHECK (char_length(trim(learning_goal)) >= 1),
  difficulty text NOT NULL CHECK (difficulty IN ('beginner', 'intermediate', 'advanced')),
  question_type text NOT NULL CHECK (question_type IN ('mcq', 'true_false')),
  prompt text NOT NULL CHECK (char_length(trim(prompt)) >= 1),
  options jsonb NOT NULL DEFAULT '[]'::jsonb
    CHECK (jsonb_typeof(options) = 'array'),
  correct_answer jsonb NOT NULL,
  explanation text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_question_bank_mcq_options
    CHECK (question_type <> 'mcq' OR jsonb_array_length(options) >= 2)
);

-- 2.11 quizzes: Quiz-level metadata, difficulty & approval state
CREATE TABLE public.quizzes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  teacher_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(trim(title)) >= 1),
  topic text NOT NULL CHECK (char_length(trim(topic)) >= 1),
  learning_goals jsonb NOT NULL DEFAULT '[]'::jsonb
    CHECK (jsonb_typeof(learning_goals) = 'array'),
  difficulty text NOT NULL CHECK (difficulty IN ('beginner', 'intermediate', 'advanced', 'mixed')),
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'approved', 'published', 'archived')),
  due_at timestamptz,
  time_limit_minutes integer CHECK (time_limit_minutes IS NULL OR time_limit_minutes > 0),
  show_results_after_submission boolean NOT NULL DEFAULT true,
  approved_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  approved_at timestamptz,
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 2.12 quiz_forms: Three parallel A/B/C forms (10 validated questions each)
-- NOTE: Teacher-only RLS because questions JSONB contains answer keys and explanations.
CREATE TABLE public.quiz_forms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quiz_id uuid NOT NULL REFERENCES public.quizzes(id) ON DELETE CASCADE,
  form_code text NOT NULL CHECK (form_code IN ('A', 'B', 'C')),
  questions jsonb NOT NULL
    CHECK (jsonb_typeof(questions) = 'array' AND jsonb_array_length(questions) = 10),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_quiz_forms_quiz_code UNIQUE (quiz_id, form_code)
);

-- 2.13 quiz_assignments: Maps a quiz to a class and form-assignment mode
CREATE TABLE public.quiz_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quiz_id uuid NOT NULL REFERENCES public.quizzes(id) ON DELETE CASCADE,
  class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  form_assignment_mode text NOT NULL DEFAULT 'rotating_forms'
    CHECK (form_assignment_mode IN ('same_form', 'rotating_forms')),
  selected_form_code text CHECK (selected_form_code IS NULL OR selected_form_code IN ('A', 'B', 'C')),
  is_open boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_quiz_assignments_quiz_class UNIQUE (quiz_id, class_id)
);

-- 2.14 quiz_attempts: Student quiz attempts (scores set server-side only)
CREATE TABLE public.quiz_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quiz_assignment_id uuid NOT NULL REFERENCES public.quiz_assignments(id) ON DELETE CASCADE,
  quiz_form_id uuid NOT NULL REFERENCES public.quiz_forms(id) ON DELETE RESTRICT,
  student_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  started_at timestamptz NOT NULL DEFAULT now(),
  submitted_at timestamptz,
  score numeric(6,2) CHECK (score IS NULL OR score >= 0),
  max_score numeric(6,2) CHECK (max_score IS NULL OR max_score > 0),
  status text NOT NULL DEFAULT 'in_progress'
    CHECK (status IN ('in_progress', 'submitted', 'graded')),
  visibility_warning_count integer NOT NULL DEFAULT 0 CHECK (visibility_warning_count >= 0),
  CONSTRAINT uq_quiz_attempts_assignment_student UNIQUE (quiz_assignment_id, student_id),
  CONSTRAINT chk_quiz_attempts_score_bounds CHECK (score IS NULL OR max_score IS NULL OR score <= max_score)
);

-- 2.15 quiz_answers: Student responses per question in an attempt
CREATE TABLE public.quiz_answers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  attempt_id uuid NOT NULL REFERENCES public.quiz_attempts(id) ON DELETE CASCADE,
  question_id text NOT NULL CHECK (char_length(trim(question_id)) >= 1),
  answer jsonb NOT NULL,
  is_correct boolean,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_quiz_answers_attempt_question UNIQUE (attempt_id, question_id)
);

-- 2.16 assignments: Non-quiz class assignments
CREATE TABLE public.assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  teacher_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(trim(title)) >= 1),
  instructions text NOT NULL CHECK (char_length(trim(instructions)) >= 1),
  due_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 2.17 notifications: In-app notifications & 72h/48h due-date reminders
CREATE TABLE public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  related_type text NOT NULL CHECK (related_type IN ('quiz', 'assignment', 'lesson_pack', 'class', 'system')),
  related_id uuid,
  reminder_offset_hours integer CHECK (reminder_offset_hours IS NULL OR reminder_offset_hours IN (72, 48)),
  title text,
  message text,
  scheduled_for timestamptz NOT NULL DEFAULT now(),
  sent_at timestamptz,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 3. Indexes
-- ----------------------------------------------------------------------------
CREATE INDEX idx_profiles_role ON public.profiles(role);

CREATE INDEX idx_classes_teacher_id ON public.classes(teacher_id);
CREATE INDEX idx_classes_active_join_code ON public.classes(join_code) WHERE is_active = true;

CREATE INDEX idx_class_members_class_id ON public.class_members(class_id);
CREATE INDEX idx_class_members_student_status ON public.class_members(student_id, status);

CREATE INDEX idx_lesson_packs_class_status_created ON public.lesson_packs(class_id, status, created_at DESC);
CREATE INDEX idx_lesson_packs_teacher_id ON public.lesson_packs(teacher_id);

CREATE INDEX idx_lesson_sections_pack_seq ON public.lesson_sections(lesson_pack_id, sequence_no);
CREATE INDEX idx_diff_activities_pack_tier ON public.differentiated_activities(lesson_pack_id, tier);

CREATE INDEX idx_lesson_sessions_pack_date ON public.lesson_sessions(lesson_pack_id, session_date DESC);
CREATE INDEX idx_lesson_sessions_teacher_id ON public.lesson_sessions(teacher_id);
CREATE INDEX idx_lesson_session_sections_session ON public.lesson_session_sections(lesson_session_id);
CREATE INDEX idx_lesson_session_sections_section ON public.lesson_session_sections(lesson_section_id);

CREATE INDEX idx_continuation_plans_pack_status ON public.continuation_plans(lesson_pack_id, status);
CREATE INDEX idx_continuation_plans_source_session ON public.continuation_plans(source_session_id);
CREATE INDEX idx_continuation_plans_teacher_id ON public.continuation_plans(teacher_id);

CREATE INDEX idx_question_bank_teacher_topic ON public.question_bank(teacher_id, subject, topic, difficulty);

CREATE INDEX idx_quizzes_class_status_due ON public.quizzes(class_id, status, due_at);
CREATE INDEX idx_quizzes_teacher_id ON public.quizzes(teacher_id);

CREATE INDEX idx_quiz_forms_quiz_code ON public.quiz_forms(quiz_id, form_code);

CREATE INDEX idx_quiz_assignments_class_open ON public.quiz_assignments(class_id, is_open);
CREATE INDEX idx_quiz_assignments_quiz_id ON public.quiz_assignments(quiz_id);

CREATE INDEX idx_quiz_attempts_assignment_student ON public.quiz_attempts(quiz_assignment_id, student_id);
CREATE INDEX idx_quiz_attempts_form_id ON public.quiz_attempts(quiz_form_id);
CREATE INDEX idx_quiz_attempts_student_status ON public.quiz_attempts(student_id, status);

CREATE INDEX idx_quiz_answers_attempt_id ON public.quiz_answers(attempt_id);

CREATE INDEX idx_assignments_class_status_due ON public.assignments(class_id, status, due_at);
CREATE INDEX idx_assignments_teacher_id ON public.assignments(teacher_id);

CREATE INDEX idx_notifications_user_scheduled ON public.notifications(user_id, scheduled_for DESC);
CREATE INDEX idx_notifications_unread ON public.notifications(user_id, read_at) WHERE read_at IS NULL;
CREATE UNIQUE INDEX uq_notifications_reminder
  ON public.notifications(user_id, related_type, related_id, reminder_offset_hours)
  WHERE related_id IS NOT NULL AND reminder_offset_hours IS NOT NULL;

-- ----------------------------------------------------------------------------
-- 4. Updated-at Triggers
-- ----------------------------------------------------------------------------
CREATE TRIGGER trg_profiles_updated_at BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_classes_updated_at BEFORE UPDATE ON public.classes
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_lesson_packs_updated_at BEFORE UPDATE ON public.lesson_packs
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_differentiated_activities_updated_at BEFORE UPDATE ON public.differentiated_activities
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_continuation_plans_updated_at BEFORE UPDATE ON public.continuation_plans
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_question_bank_updated_at BEFORE UPDATE ON public.question_bank
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_quizzes_updated_at BEFORE UPDATE ON public.quizzes
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_quiz_forms_updated_at BEFORE UPDATE ON public.quiz_forms
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_quiz_answers_updated_at BEFORE UPDATE ON public.quiz_answers
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_assignments_updated_at BEFORE UPDATE ON public.assignments
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 5. Integrity, Approval Lifecycle & Anti-Tampering Triggers
-- ----------------------------------------------------------------------------

-- 5.1 Auto-create profile when a new Supabase Auth user is created
-- NOTE: Defaults to 'student'. Teacher accounts in production should be assigned
-- by an admin/service-role workflow or vetted signup hook.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role text := 'student';
  v_raw_role text := NEW.raw_user_meta_data ->> 'role';
  v_display_name text := COALESCE(
    NULLIF(trim(NEW.raw_user_meta_data ->> 'display_name'), ''),
    NULLIF(trim(NEW.raw_user_meta_data ->> 'full_name'), ''),
    split_part(COALESCE(NEW.email, 'User'), '@', 1)
  );
BEGIN
  IF v_raw_role IN ('teacher', 'student') THEN
    v_role := v_raw_role;
  END IF;

  INSERT INTO public.profiles (id, display_name, role)
  VALUES (NEW.id, v_display_name, v_role)
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 5.2 Prevent authenticated/anon users from changing their own role
CREATE OR REPLACE FUNCTION public.protect_profile_role()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.role IS DISTINCT FROM OLD.role
     AND current_user IN ('authenticated', 'anon') THEN
    RAISE EXCEPTION 'Changing profile role is not permitted';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_profiles_protect_role
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.protect_profile_role();

-- 5.3 Normalize join codes to uppercase & trimmed
CREATE OR REPLACE FUNCTION public.normalize_class_join_code()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.join_code := upper(trim(NEW.join_code));
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_classes_normalize_join_code
  BEFORE INSERT OR UPDATE OF join_code ON public.classes
  FOR EACH ROW EXECUTE FUNCTION public.normalize_class_join_code();

-- 5.4 Enforce lesson_packs approval-before-publish and re-approval on content edits
CREATE OR REPLACE FUNCTION public.enforce_lesson_pack_lifecycle()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_content_changed boolean := false;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status = 'published' THEN
      RAISE EXCEPTION 'Lesson pack must be created as draft and explicitly approved before publishing';
    END IF;
    IF NEW.status = 'approved' THEN
      NEW.approved_by := COALESCE(NEW.approved_by, auth.uid());
      NEW.approved_at := COALESCE(NEW.approved_at, now());
    END IF;
    RETURN NEW;
  END IF;

  v_content_changed := (
    NEW.subject IS DISTINCT FROM OLD.subject
    OR NEW.topic IS DISTINCT FROM OLD.topic
    OR NEW.learning_goals IS DISTINCT FROM OLD.learning_goals
    OR NEW.education_level IS DISTINCT FROM OLD.education_level
    OR NEW.ability_context IS DISTINCT FROM OLD.ability_context
    OR NEW.planned_duration_minutes IS DISTINCT FROM OLD.planned_duration_minutes
    OR NEW.lesson_plan IS DISTINCT FROM OLD.lesson_plan
  );

  -- Any content edit on an approved/published pack invalidates approval & bumps version
  IF v_content_changed AND OLD.status IN ('approved', 'published') AND NEW.status <> 'archived' THEN
    NEW.status := 'draft';
    NEW.version := OLD.version + 1;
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
      RAISE EXCEPTION 'Lesson pack must be approved before publishing';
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

CREATE TRIGGER trg_lesson_packs_lifecycle
  BEFORE INSERT OR UPDATE ON public.lesson_packs
  FOR EACH ROW EXECUTE FUNCTION public.enforce_lesson_pack_lifecycle();

-- 5.5 Editing differentiated_activities invalidates parent lesson_pack approval if already approved/published
CREATE OR REPLACE FUNCTION public.invalidate_pack_on_activity_edit()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  UPDATE public.lesson_packs
  SET status = 'draft',
      version = version + 1,
      approved_by = NULL,
      approved_at = NULL,
      published_at = NULL
  WHERE id = NEW.lesson_pack_id
    AND status IN ('approved', 'published');

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_differentiated_activities_invalidate_pack
  AFTER UPDATE ON public.differentiated_activities
  FOR EACH ROW EXECUTE FUNCTION public.invalidate_pack_on_activity_edit();

-- 5.6 Enforce quizzes approval/publish rules: A, B, and C forms must each exist with 10 questions
CREATE OR REPLACE FUNCTION public.enforce_quiz_lifecycle()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_code text;
  v_form_count integer;
  v_content_changed boolean := false;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status IN ('approved', 'published') THEN
      RAISE EXCEPTION 'Quiz must start as draft so forms A, B, and C can be validated before approval';
    END IF;
    RETURN NEW;
  END IF;

  v_content_changed := (
    NEW.title IS DISTINCT FROM OLD.title
    OR NEW.topic IS DISTINCT FROM OLD.topic
    OR NEW.learning_goals IS DISTINCT FROM OLD.learning_goals
    OR NEW.difficulty IS DISTINCT FROM OLD.difficulty
  );

  IF v_content_changed AND OLD.status IN ('approved', 'published') AND NEW.status <> 'archived' THEN
    NEW.status := 'draft';
    NEW.approved_by := NULL;
    NEW.approved_at := NULL;
    NEW.published_at := NULL;
    RETURN NEW;
  END IF;

  IF NEW.status IN ('approved', 'published') AND OLD.status IS DISTINCT FROM NEW.status THEN
    FOREACH v_code IN ARRAY ARRAY['A', 'B', 'C'] LOOP
      SELECT count(*) INTO v_form_count
      FROM public.quiz_forms qf
      WHERE qf.quiz_id = NEW.id
        AND qf.form_code = v_code
        AND jsonb_array_length(qf.questions) = 10;

      IF v_form_count <> 1 THEN
        RAISE EXCEPTION 'Cannot approve/publish quiz %: form % must exist with exactly 10 questions',
          NEW.id, v_code;
      END IF;
    END LOOP;
  END IF;

  IF NEW.status = 'approved' AND OLD.status IS DISTINCT FROM 'approved' THEN
    NEW.approved_by := COALESCE(NEW.approved_by, auth.uid());
    NEW.approved_at := COALESCE(NEW.approved_at, now());
  ELSIF NEW.status = 'published' AND OLD.status IS DISTINCT FROM 'published' THEN
    IF OLD.status <> 'approved' AND (NEW.approved_by IS NULL OR NEW.approved_at IS NULL) THEN
      RAISE EXCEPTION 'Quiz must be approved before publishing';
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

CREATE TRIGGER trg_quizzes_lifecycle
  BEFORE INSERT OR UPDATE ON public.quizzes
  FOR EACH ROW EXECUTE FUNCTION public.enforce_quiz_lifecycle();

-- 5.7 Editing quiz_forms invalidates parent quiz approval if already approved/published
CREATE OR REPLACE FUNCTION public.invalidate_quiz_on_form_edit()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  UPDATE public.quizzes
  SET status = 'draft',
      approved_by = NULL,
      approved_at = NULL,
      published_at = NULL
  WHERE id = NEW.quiz_id
    AND status IN ('approved', 'published');

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_quiz_forms_invalidate_quiz
  AFTER UPDATE OF form_code, questions ON public.quiz_forms
  FOR EACH ROW EXECUTE FUNCTION public.invalidate_quiz_on_form_edit();

-- 5.8 Validate quiz_assignments class consistency
CREATE OR REPLACE FUNCTION public.validate_quiz_assignment_class()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_quiz_class_id uuid;
BEGIN
  SELECT q.class_id INTO v_quiz_class_id
  FROM public.quizzes q
  WHERE q.id = NEW.quiz_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Quiz % not found', NEW.quiz_id;
  END IF;

  IF NEW.class_id IS DISTINCT FROM v_quiz_class_id THEN
    RAISE EXCEPTION 'quiz_assignments.class_id must match quizzes.class_id';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_quiz_assignments_class
  BEFORE INSERT OR UPDATE ON public.quiz_assignments
  FOR EACH ROW EXECUTE FUNCTION public.validate_quiz_assignment_class();

-- 5.9 Protect quiz_attempts scores & status from direct student tampering
CREATE OR REPLACE FUNCTION public.protect_quiz_attempt_scores()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_is_student boolean;
BEGIN
  IF current_user IN ('authenticated', 'anon') THEN
    SELECT (p.role = 'student') INTO v_is_student
    FROM public.profiles p
    WHERE p.id = auth.uid();

    IF COALESCE(v_is_student, true) THEN
      IF TG_OP = 'INSERT' THEN
        IF NEW.score IS NOT NULL
           OR NEW.max_score IS NOT NULL
           OR NEW.submitted_at IS NOT NULL
           OR NEW.status <> 'in_progress' THEN
          RAISE EXCEPTION 'Students cannot set quiz scores or submission status directly';
        END IF;
      ELSIF TG_OP = 'UPDATE' THEN
        IF NEW.score IS DISTINCT FROM OLD.score
           OR NEW.max_score IS DISTINCT FROM OLD.max_score
           OR NEW.submitted_at IS DISTINCT FROM OLD.submitted_at
           OR NEW.status IS DISTINCT FROM OLD.status
           OR NEW.quiz_assignment_id IS DISTINCT FROM OLD.quiz_assignment_id
           OR NEW.quiz_form_id IS DISTINCT FROM OLD.quiz_form_id
           OR NEW.student_id IS DISTINCT FROM OLD.student_id THEN
          RAISE EXCEPTION 'Students cannot modify quiz scores, assigned form, or status directly; use submit_quiz_attempt';
        END IF;
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_quiz_attempts_protect_scores
  BEFORE INSERT OR UPDATE ON public.quiz_attempts
  FOR EACH ROW EXECUTE FUNCTION public.protect_quiz_attempt_scores();

-- 5.10 Validate quiz_answers belong to assigned quiz_form questions & block tampering on is_correct
CREATE OR REPLACE FUNCTION public.validate_and_protect_quiz_answer()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_attempt public.quiz_attempts%ROWTYPE;
  v_questions jsonb;
  v_question_exists boolean := false;
  v_is_student boolean;
BEGIN
  SELECT * INTO v_attempt
  FROM public.quiz_attempts
  WHERE id = NEW.attempt_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Quiz attempt % not found', NEW.attempt_id;
  END IF;

  SELECT qf.questions INTO v_questions
  FROM public.quiz_forms qf
  WHERE qf.id = v_attempt.quiz_form_id;

  SELECT EXISTS (
    SELECT 1
    FROM jsonb_array_elements(COALESCE(v_questions, '[]'::jsonb)) AS elem
    WHERE elem ->> 'id' = NEW.question_id
  ) INTO v_question_exists;

  IF NOT v_question_exists THEN
    RAISE EXCEPTION 'Question ID % does not exist in assigned quiz form %',
      NEW.question_id, v_attempt.quiz_form_id;
  END IF;

  IF current_user IN ('authenticated', 'anon') THEN
    SELECT (p.role = 'student') INTO v_is_student
    FROM public.profiles p
    WHERE p.id = auth.uid();

    IF COALESCE(v_is_student, true) THEN
      IF v_attempt.status <> 'in_progress' THEN
        RAISE EXCEPTION 'Cannot modify answers after quiz attempt submission';
      END IF;

      IF TG_OP = 'INSERT' AND NEW.is_correct IS NOT NULL THEN
        RAISE EXCEPTION 'Students cannot set is_correct on quiz answers';
      ELSIF TG_OP = 'UPDATE' AND (
        NEW.is_correct IS DISTINCT FROM OLD.is_correct
        OR NEW.attempt_id IS DISTINCT FROM OLD.attempt_id
        OR NEW.question_id IS DISTINCT FROM OLD.question_id
      ) THEN
        RAISE EXCEPTION 'Students cannot modify grading fields on quiz answers';
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_quiz_answers_validate_protect
  BEFORE INSERT OR UPDATE ON public.quiz_answers
  FOR EACH ROW EXECUTE FUNCTION public.validate_and_protect_quiz_answer();

-- 5.11 Protect notifications: recipients may only update read_at
CREATE OR REPLACE FUNCTION public.protect_notification_update()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF current_user IN ('authenticated', 'anon') THEN
    IF NEW.user_id IS DISTINCT FROM OLD.user_id
       OR NEW.related_type IS DISTINCT FROM OLD.related_type
       OR NEW.related_id IS DISTINCT FROM OLD.related_id
       OR NEW.reminder_offset_hours IS DISTINCT FROM OLD.reminder_offset_hours
       OR NEW.title IS DISTINCT FROM OLD.title
       OR NEW.message IS DISTINCT FROM OLD.message
       OR NEW.scheduled_for IS DISTINCT FROM OLD.scheduled_for
       OR NEW.sent_at IS DISTINCT FROM OLD.sent_at THEN
      RAISE EXCEPTION 'Only read_at may be updated on notifications';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_notifications_protect_update
  BEFORE UPDATE ON public.notifications
  FOR EACH ROW EXECUTE FUNCTION public.protect_notification_update();

-- ----------------------------------------------------------------------------
-- 6. SECURITY DEFINER RLS Helper Functions (Prevent Circular RLS Recursion)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_teacher()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid() AND p.role = 'teacher'
  );
$$;

CREATE OR REPLACE FUNCTION public.is_student()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid() AND p.role = 'student'
  );
$$;

CREATE OR REPLACE FUNCTION public.is_teacher_of_class(p_class_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.classes c
    WHERE c.id = p_class_id AND c.teacher_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.is_member_of_class(p_class_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.class_members cm
    WHERE cm.class_id = p_class_id
      AND cm.student_id = auth.uid()
      AND cm.status = 'active'
  );
$$;

-- ----------------------------------------------------------------------------
-- 7. Row Level Security (RLS) Policies — Enabled on All 17 Tables
-- ----------------------------------------------------------------------------
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.classes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.class_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lesson_packs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lesson_sections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.differentiated_activities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lesson_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lesson_session_sections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.continuation_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.question_bank ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quizzes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quiz_forms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quiz_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quiz_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quiz_answers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

-- 7.1 profiles
CREATE POLICY profiles_select_self
  ON public.profiles FOR SELECT TO authenticated
  USING (id = (SELECT auth.uid()));

CREATE POLICY profiles_select_teacher_roster
  ON public.profiles FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.class_members cm
      JOIN public.classes c ON c.id = cm.class_id
      WHERE cm.student_id = profiles.id
        AND c.teacher_id = (SELECT auth.uid())
    )
  );

CREATE POLICY profiles_select_student_teacher
  ON public.profiles FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.classes c
      JOIN public.class_members cm ON cm.class_id = c.id
      WHERE c.teacher_id = profiles.id
        AND cm.student_id = (SELECT auth.uid())
        AND cm.status = 'active'
    )
  );

CREATE POLICY profiles_insert_self
  ON public.profiles FOR INSERT TO authenticated
  WITH CHECK (id = (SELECT auth.uid()) AND role = 'student');

CREATE POLICY profiles_update_self
  ON public.profiles FOR UPDATE TO authenticated
  USING (id = (SELECT auth.uid()))
  WITH CHECK (id = (SELECT auth.uid()));

-- 7.2 classes
CREATE POLICY classes_all_teacher
  ON public.classes FOR ALL TO authenticated
  USING (teacher_id = (SELECT auth.uid()) AND public.is_teacher())
  WITH CHECK (teacher_id = (SELECT auth.uid()) AND public.is_teacher());

CREATE POLICY classes_select_student
  ON public.classes FOR SELECT TO authenticated
  USING (is_active = true AND public.is_member_of_class(id));

-- 7.3 class_members
-- Joining by join_code goes exclusively through join_class_by_code().
CREATE POLICY class_members_all_teacher
  ON public.class_members FOR ALL TO authenticated
  USING (public.is_teacher_of_class(class_id))
  WITH CHECK (public.is_teacher_of_class(class_id));

CREATE POLICY class_members_select_student
  ON public.class_members FOR SELECT TO authenticated
  USING (student_id = (SELECT auth.uid()));

-- 7.4 lesson_packs
CREATE POLICY lesson_packs_all_teacher
  ON public.lesson_packs FOR ALL TO authenticated
  USING (teacher_id = (SELECT auth.uid()) AND public.is_teacher_of_class(class_id))
  WITH CHECK (teacher_id = (SELECT auth.uid()) AND public.is_teacher_of_class(class_id));

CREATE POLICY lesson_packs_select_student
  ON public.lesson_packs FOR SELECT TO authenticated
  USING (status = 'published' AND public.is_member_of_class(class_id));

-- 7.5 lesson_sections
CREATE POLICY lesson_sections_all_teacher
  ON public.lesson_sections FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.lesson_packs lp
      WHERE lp.id = lesson_sections.lesson_pack_id
        AND lp.teacher_id = (SELECT auth.uid())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.lesson_packs lp
      WHERE lp.id = lesson_sections.lesson_pack_id
        AND lp.teacher_id = (SELECT auth.uid())
    )
  );

CREATE POLICY lesson_sections_select_student
  ON public.lesson_sections FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.lesson_packs lp
      WHERE lp.id = lesson_sections.lesson_pack_id
        AND lp.status = 'published'
        AND public.is_member_of_class(lp.class_id)
    )
  );

-- 7.6 differentiated_activities
CREATE POLICY differentiated_activities_all_teacher
  ON public.differentiated_activities FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.lesson_packs lp
      WHERE lp.id = differentiated_activities.lesson_pack_id
        AND lp.teacher_id = (SELECT auth.uid())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.lesson_packs lp
      WHERE lp.id = differentiated_activities.lesson_pack_id
        AND lp.teacher_id = (SELECT auth.uid())
    )
  );

CREATE POLICY differentiated_activities_select_student
  ON public.differentiated_activities FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.lesson_packs lp
      WHERE lp.id = differentiated_activities.lesson_pack_id
        AND lp.status = 'published'
        AND public.is_member_of_class(lp.class_id)
    )
  );

-- 7.7 lesson_sessions (strictly teacher-only)
CREATE POLICY lesson_sessions_all_teacher
  ON public.lesson_sessions FOR ALL TO authenticated
  USING (
    teacher_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.lesson_packs lp
      WHERE lp.id = lesson_sessions.lesson_pack_id
        AND lp.teacher_id = (SELECT auth.uid())
    )
  )
  WITH CHECK (
    teacher_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.lesson_packs lp
      WHERE lp.id = lesson_sessions.lesson_pack_id
        AND lp.teacher_id = (SELECT auth.uid())
    )
  );

-- 7.8 lesson_session_sections (strictly teacher-only)
CREATE POLICY lesson_session_sections_all_teacher
  ON public.lesson_session_sections FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.lesson_sessions ls
      WHERE ls.id = lesson_session_sections.lesson_session_id
        AND ls.teacher_id = (SELECT auth.uid())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.lesson_sessions ls
      WHERE ls.id = lesson_session_sections.lesson_session_id
        AND ls.teacher_id = (SELECT auth.uid())
    )
  );

-- 7.9 continuation_plans
-- Owning teacher manages; students read only if status = 'published' for their class.
CREATE POLICY continuation_plans_all_teacher
  ON public.continuation_plans FOR ALL TO authenticated
  USING (
    teacher_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.lesson_packs lp
      WHERE lp.id = continuation_plans.lesson_pack_id
        AND lp.teacher_id = (SELECT auth.uid())
    )
  )
  WITH CHECK (
    teacher_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.lesson_packs lp
      WHERE lp.id = continuation_plans.lesson_pack_id
        AND lp.teacher_id = (SELECT auth.uid())
    )
  );

CREATE POLICY continuation_plans_select_student
  ON public.continuation_plans FOR SELECT TO authenticated
  USING (
    status = 'published'
    AND EXISTS (
      SELECT 1 FROM public.lesson_packs lp
      WHERE lp.id = continuation_plans.lesson_pack_id
        AND public.is_member_of_class(lp.class_id)
    )
  );

-- 7.10 question_bank (strictly teacher-only)
CREATE POLICY question_bank_all_teacher
  ON public.question_bank FOR ALL TO authenticated
  USING (teacher_id = (SELECT auth.uid()) AND public.is_teacher())
  WITH CHECK (teacher_id = (SELECT auth.uid()) AND public.is_teacher());

-- 7.11 quizzes
CREATE POLICY quizzes_all_teacher
  ON public.quizzes FOR ALL TO authenticated
  USING (teacher_id = (SELECT auth.uid()) AND public.is_teacher_of_class(class_id))
  WITH CHECK (teacher_id = (SELECT auth.uid()) AND public.is_teacher_of_class(class_id));

CREATE POLICY quizzes_select_student
  ON public.quizzes FOR SELECT TO authenticated
  USING (status = 'published' AND public.is_member_of_class(class_id));

-- 7.12 quiz_forms (strictly teacher-only because JSONB contains answer keys!)
-- Students access sanitized questions exclusively via get_student_quiz_questions().
CREATE POLICY quiz_forms_all_teacher
  ON public.quiz_forms FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.quizzes q
      WHERE q.id = quiz_forms.quiz_id
        AND q.teacher_id = (SELECT auth.uid())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.quizzes q
      WHERE q.id = quiz_forms.quiz_id
        AND q.teacher_id = (SELECT auth.uid())
    )
  );

-- 7.13 quiz_assignments
CREATE POLICY quiz_assignments_all_teacher
  ON public.quiz_assignments FOR ALL TO authenticated
  USING (
    public.is_teacher_of_class(class_id)
    AND EXISTS (
      SELECT 1 FROM public.quizzes q
      WHERE q.id = quiz_assignments.quiz_id
        AND q.teacher_id = (SELECT auth.uid())
    )
  )
  WITH CHECK (
    public.is_teacher_of_class(class_id)
    AND EXISTS (
      SELECT 1 FROM public.quizzes q
      WHERE q.id = quiz_assignments.quiz_id
        AND q.teacher_id = (SELECT auth.uid())
    )
  );

CREATE POLICY quiz_assignments_select_student
  ON public.quiz_assignments FOR SELECT TO authenticated
  USING (
    public.is_member_of_class(class_id)
    AND EXISTS (
      SELECT 1 FROM public.quizzes q
      WHERE q.id = quiz_assignments.quiz_id
        AND q.status = 'published'
    )
  );

-- 7.14 quiz_attempts
-- Teachers read attempts for their quizzes; students read only their own attempts.
-- Attempt creation, visibility warnings, and grading happen through RPCs.
CREATE POLICY quiz_attempts_select_teacher
  ON public.quiz_attempts FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.quiz_assignments qa
      JOIN public.quizzes q ON q.id = qa.quiz_id
      WHERE qa.id = quiz_attempts.quiz_assignment_id
        AND q.teacher_id = (SELECT auth.uid())
    )
  );

CREATE POLICY quiz_attempts_select_student
  ON public.quiz_attempts FOR SELECT TO authenticated
  USING (student_id = (SELECT auth.uid()));

-- 7.15 quiz_answers
CREATE POLICY quiz_answers_select_teacher
  ON public.quiz_answers FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.quiz_attempts att
      JOIN public.quiz_assignments qa ON qa.id = att.quiz_assignment_id
      JOIN public.quizzes q ON q.id = qa.quiz_id
      WHERE att.id = quiz_answers.attempt_id
        AND q.teacher_id = (SELECT auth.uid())
    )
  );

CREATE POLICY quiz_answers_select_student
  ON public.quiz_answers FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.quiz_attempts att
      WHERE att.id = quiz_answers.attempt_id
        AND att.student_id = (SELECT auth.uid())
    )
  );

CREATE POLICY quiz_answers_insert_student
  ON public.quiz_answers FOR INSERT TO authenticated
  WITH CHECK (
    is_correct IS NULL
    AND EXISTS (
      SELECT 1
      FROM public.quiz_attempts att
      JOIN public.quiz_assignments qa ON qa.id = att.quiz_assignment_id
      JOIN public.quizzes q ON q.id = qa.quiz_id
      WHERE att.id = quiz_answers.attempt_id
        AND att.student_id = (SELECT auth.uid())
        AND att.status = 'in_progress'
        AND qa.is_open = true
        AND (q.due_at IS NULL OR now() <= q.due_at)
    )
  );

CREATE POLICY quiz_answers_update_student
  ON public.quiz_answers FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.quiz_attempts att
      JOIN public.quiz_assignments qa ON qa.id = att.quiz_assignment_id
      JOIN public.quizzes q ON q.id = qa.quiz_id
      WHERE att.id = quiz_answers.attempt_id
        AND att.student_id = (SELECT auth.uid())
        AND att.status = 'in_progress'
        AND qa.is_open = true
        AND (q.due_at IS NULL OR now() <= q.due_at)
    )
  )
  WITH CHECK (is_correct IS NULL);

-- 7.16 assignments
CREATE POLICY assignments_all_teacher
  ON public.assignments FOR ALL TO authenticated
  USING (teacher_id = (SELECT auth.uid()) AND public.is_teacher_of_class(class_id))
  WITH CHECK (teacher_id = (SELECT auth.uid()) AND public.is_teacher_of_class(class_id));

CREATE POLICY assignments_select_student
  ON public.assignments FOR SELECT TO authenticated
  USING (status = 'published' AND public.is_member_of_class(class_id));

-- 7.17 notifications
CREATE POLICY notifications_select_self
  ON public.notifications FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));

CREATE POLICY notifications_update_self
  ON public.notifications FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

CREATE POLICY notifications_delete_self
  ON public.notifications FOR DELETE TO authenticated
  USING (user_id = (SELECT auth.uid()));

-- ----------------------------------------------------------------------------
-- 8. Production-Safe RPC Functions (SECURITY DEFINER)
-- ----------------------------------------------------------------------------

-- 8.1 Preview limited class info before joining (never exposes join_code list)
CREATE OR REPLACE FUNCTION public.preview_class_by_code(p_join_code text)
RETURNS TABLE (
  id uuid,
  name text,
  subject text,
  education_level text,
  description text,
  teacher_display_name text
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  RETURN QUERY
  SELECT
    c.id,
    c.name,
    c.subject,
    c.education_level,
    c.description,
    p.display_name AS teacher_display_name
  FROM public.classes c
  JOIN public.profiles p ON p.id = c.teacher_id
  WHERE c.join_code = upper(trim(p_join_code))
    AND c.is_active = true;
END;
$$;

-- 8.2 Student joins a class using a validated join code
CREATE OR REPLACE FUNCTION public.join_class_by_code(p_join_code text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_class public.classes%ROWTYPE;
BEGIN
  IF v_uid IS NULL OR NOT public.is_student() THEN
    RAISE EXCEPTION 'Only authenticated student accounts can join classes with a join code';
  END IF;

  SELECT * INTO v_class
  FROM public.classes c
  WHERE c.join_code = upper(trim(p_join_code))
    AND c.is_active = true;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invalid or inactive class join code';
  END IF;

  INSERT INTO public.class_members (class_id, student_id, status, joined_at)
  VALUES (v_class.id, v_uid, 'active', now())
  ON CONFLICT (class_id, student_id)
  DO UPDATE SET status = 'active', joined_at = now();

  RETURN v_class.id;
END;
$$;

-- 8.3 Student starts (or resumes) a quiz attempt; server assigns A/B/C form
CREATE OR REPLACE FUNCTION public.start_quiz_attempt(p_quiz_assignment_id uuid)
RETURNS public.quiz_attempts
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_qa public.quiz_assignments%ROWTYPE;
  v_quiz public.quizzes%ROWTYPE;
  v_existing public.quiz_attempts%ROWTYPE;
  v_form_code text;
  v_form_id uuid;
  v_attempt_count integer;
  v_created public.quiz_attempts%ROWTYPE;
BEGIN
  IF v_uid IS NULL OR NOT public.is_student() THEN
    RAISE EXCEPTION 'Only authenticated students can start quiz attempts';
  END IF;

  SELECT * INTO v_qa
  FROM public.quiz_assignments
  WHERE id = p_quiz_assignment_id;

  IF NOT FOUND OR NOT v_qa.is_open THEN
    RAISE EXCEPTION 'Quiz assignment not found or closed';
  END IF;

  IF NOT public.is_member_of_class(v_qa.class_id) THEN
    RAISE EXCEPTION 'You are not an active member of this class';
  END IF;

  SELECT * INTO v_quiz
  FROM public.quizzes
  WHERE id = v_qa.quiz_id
    AND status = 'published';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Quiz is not published';
  END IF;

  SELECT * INTO v_existing
  FROM public.quiz_attempts att
  WHERE att.quiz_assignment_id = p_quiz_assignment_id
    AND att.student_id = v_uid;

  IF FOUND THEN
    RETURN v_existing;
  END IF;

  IF v_quiz.due_at IS NOT NULL AND now() > v_quiz.due_at THEN
    RAISE EXCEPTION 'Quiz deadline has passed';
  END IF;

  IF v_qa.form_assignment_mode = 'same_form' AND v_qa.selected_form_code IS NOT NULL THEN
    v_form_code := v_qa.selected_form_code;
  ELSE
    SELECT count(*) INTO v_attempt_count
    FROM public.quiz_attempts att
    WHERE att.quiz_assignment_id = p_quiz_assignment_id;

    v_form_code := (ARRAY['A', 'B', 'C'])[1 + (v_attempt_count % 3)];
  END IF;

  SELECT qf.id INTO v_form_id
  FROM public.quiz_forms qf
  WHERE qf.quiz_id = v_quiz.id
    AND qf.form_code = v_form_code;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Assigned quiz form % is missing', v_form_code;
  END IF;

  INSERT INTO public.quiz_attempts (
    quiz_assignment_id, quiz_form_id, student_id, status, started_at
  )
  VALUES (
    p_quiz_assignment_id, v_form_id, v_uid, 'in_progress', now()
  )
  RETURNING * INTO v_created;

  RETURN v_created;
END;
$$;

-- 8.4 Return sanitized questions (NO correct_option/correct_answer/explanation)
CREATE OR REPLACE FUNCTION public.get_student_quiz_questions(p_attempt_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_attempt public.quiz_attempts%ROWTYPE;
  v_questions jsonb;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT * INTO v_attempt
  FROM public.quiz_attempts
  WHERE id = p_attempt_id;

  IF NOT FOUND OR v_attempt.student_id <> v_uid THEN
    RAISE EXCEPTION 'Forbidden or attempt not found';
  END IF;

  SELECT COALESCE(
    jsonb_agg(
      (elem - 'correct_option' - 'correct_answer' - 'explanation')
    ),
    '[]'::jsonb
  )
  INTO v_questions
  FROM public.quiz_forms qf,
       LATERAL jsonb_array_elements(qf.questions) AS elem
  WHERE qf.id = v_attempt.quiz_form_id;

  RETURN v_questions;
END;
$$;

-- 8.5 Record optional browser visibility warning during an active attempt
CREATE OR REPLACE FUNCTION public.record_visibility_warning(p_attempt_id uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_new_count integer;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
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

  RETURN v_new_count;
END;
$$;

-- 8.6 Submit & auto-grade objective quiz answers server-side
CREATE OR REPLACE FUNCTION public.submit_quiz_attempt(p_attempt_id uuid)
RETURNS public.quiz_attempts
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_attempt public.quiz_attempts%ROWTYPE;
  v_qa public.quiz_assignments%ROWTYPE;
  v_quiz public.quizzes%ROWTYPE;
  v_questions jsonb;
  v_q jsonb;
  v_qid text;
  v_expected jsonb;
  v_student_ans jsonb;
  v_is_correct boolean;
  v_total integer := 0;
  v_correct_count integer := 0;
  v_updated public.quiz_attempts%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT * INTO v_attempt
  FROM public.quiz_attempts
  WHERE id = p_attempt_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Attempt not found';
  END IF;

  IF v_attempt.student_id <> v_uid THEN
    RAISE EXCEPTION 'Forbidden: you do not own this attempt';
  END IF;

  IF v_attempt.status <> 'in_progress' THEN
    RAISE EXCEPTION 'Attempt already submitted';
  END IF;

  SELECT * INTO v_qa FROM public.quiz_assignments WHERE id = v_attempt.quiz_assignment_id;
  SELECT * INTO v_quiz FROM public.quizzes WHERE id = v_qa.quiz_id;

  IF v_quiz.due_at IS NOT NULL AND now() > (v_quiz.due_at + interval '60 seconds') THEN
    RAISE EXCEPTION 'Quiz deadline has closed';
  END IF;

  SELECT qf.questions INTO v_questions
  FROM public.quiz_forms qf
  WHERE qf.id = v_attempt.quiz_form_id;

  FOR v_q IN SELECT * FROM jsonb_array_elements(COALESCE(v_questions, '[]'::jsonb)) LOOP
    v_total := v_total + 1;
    v_qid := v_q ->> 'id';
    v_expected := COALESCE(v_q -> 'correct_answer', v_q -> 'correct_option');

    SELECT ans.answer INTO v_student_ans
    FROM public.quiz_answers ans
    WHERE ans.attempt_id = v_attempt.id
      AND ans.question_id = v_qid;

    IF FOUND THEN
      v_is_correct := (v_student_ans = v_expected);
      UPDATE public.quiz_answers
      SET is_correct = v_is_correct
      WHERE attempt_id = v_attempt.id
        AND question_id = v_qid;

      IF v_is_correct THEN
        v_correct_count := v_correct_count + 1;
      END IF;
    END IF;
  END LOOP;

  UPDATE public.quiz_attempts
  SET status = 'graded',
      score = v_correct_count,
      max_score = v_total,
      submitted_at = now()
  WHERE id = v_attempt.id
  RETURNING * INTO v_updated;

  RETURN v_updated;
END;
$$;

-- 8.7 Post-submission review (releases answers/explanations ONLY after submission)
CREATE OR REPLACE FUNCTION public.get_quiz_attempt_review(p_attempt_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_attempt public.quiz_attempts%ROWTYPE;
  v_qa public.quiz_assignments%ROWTYPE;
  v_quiz public.quizzes%ROWTYPE;
  v_questions jsonb;
  v_answers jsonb;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT * INTO v_attempt FROM public.quiz_attempts WHERE id = p_attempt_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Attempt not found';
  END IF;

  SELECT * INTO v_qa FROM public.quiz_assignments WHERE id = v_attempt.quiz_assignment_id;
  SELECT * INTO v_quiz FROM public.quizzes WHERE id = v_qa.quiz_id;

  IF v_uid <> v_quiz.teacher_id THEN
    IF v_uid <> v_attempt.student_id THEN
      RAISE EXCEPTION 'Forbidden';
    END IF;
    IF v_attempt.status NOT IN ('submitted', 'graded') THEN
      RAISE EXCEPTION 'Answer keys are locked until submission';
    END IF;
    IF NOT v_quiz.show_results_after_submission THEN
      RAISE EXCEPTION 'Result review is disabled by the teacher';
    END IF;
  END IF;

  SELECT qf.questions INTO v_questions
  FROM public.quiz_forms qf
  WHERE qf.id = v_attempt.quiz_form_id;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'question_id', ans.question_id,
        'answer', ans.answer,
        'is_correct', ans.is_correct
      )
    ),
    '[]'::jsonb
  )
  INTO v_answers
  FROM public.quiz_answers ans
  WHERE ans.attempt_id = v_attempt.id;

  RETURN jsonb_build_object(
    'attempt', to_jsonb(v_attempt),
    'questions', COALESCE(v_questions, '[]'::jsonb),
    'answers', v_answers
  );
END;
$$;

-- Restrict RPC execution to authenticated users only
REVOKE ALL ON FUNCTION public.preview_class_by_code(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.preview_class_by_code(text) TO authenticated;

REVOKE ALL ON FUNCTION public.join_class_by_code(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.join_class_by_code(text) TO authenticated;

REVOKE ALL ON FUNCTION public.start_quiz_attempt(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.start_quiz_attempt(uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.get_student_quiz_questions(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_student_quiz_questions(uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.record_visibility_warning(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_visibility_warning(uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.submit_quiz_attempt(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_quiz_attempt(uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.get_quiz_attempt_review(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_quiz_attempt_review(uuid) TO authenticated;

-- ----------------------------------------------------------------------------
-- 9. Privilege Hardening & Supabase Realtime Setup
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
        AND tablename = 'notifications'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
    END IF;
  END IF;
END $$;

COMMIT;
