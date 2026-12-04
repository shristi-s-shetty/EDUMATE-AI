-- ============================================================================
-- Edumate AI — Database Verification Script
-- File: supabase/verify_database.sql
--
-- Run in Supabase SQL Editor AFTER executing 001_initial_schema.sql and
-- 002_complete_setup.sql. Read-only inspection (makes zero changes).
-- ============================================================================

-- 1. Verify all public tables and confirm RLS is enabled on EVERY table
SELECT
  t.tablename AS table_name,
  t.rowsecurity AS rls_enabled
FROM pg_tables t
WHERE t.schemaname = 'public'
ORDER BY t.tablename;

-- 2. Verify all columns across public tables
SELECT
  c.table_name,
  c.ordinal_position,
  c.column_name,
  c.data_type,
  c.is_nullable,
  c.column_default
FROM information_schema.columns c
WHERE c.table_schema = 'public'
ORDER BY c.table_name, c.ordinal_position;

-- 3. Verify all foreign keys and delete actions
SELECT
  tc.table_name AS child_table,
  kcu.column_name AS child_column,
  ccu.table_name AS parent_table,
  ccu.column_name AS parent_column,
  rc.delete_rule,
  tc.constraint_name
FROM information_schema.table_constraints tc
JOIN information_schema.key_column_usage kcu
  ON tc.constraint_name = kcu.constraint_name
 AND tc.table_schema = kcu.table_schema
JOIN information_schema.constraint_column_usage ccu
  ON ccu.constraint_name = tc.constraint_name
 AND ccu.table_schema = tc.table_schema
JOIN information_schema.referential_constraints rc
  ON rc.constraint_name = tc.constraint_name
 AND rc.constraint_schema = tc.table_schema
WHERE tc.constraint_type = 'FOREIGN KEY'
  AND tc.table_schema = 'public'
ORDER BY tc.table_name, kcu.column_name;

-- 4. Verify all indexes in public schema
SELECT
  tablename AS table_name,
  indexname AS index_name,
  indexdef
FROM pg_indexes
WHERE schemaname = 'public'
ORDER BY tablename, indexname;

-- 5. Verify all RLS policies on public tables AND storage.objects
SELECT
  schemaname,
  tablename,
  policyname,
  permissive,
  roles,
  cmd,
  qual,
  with_check
FROM pg_policies
WHERE schemaname IN ('public', 'storage')
ORDER BY schemaname, tablename, policyname;

-- 6. Verify functions/RPCs (SECURITY DEFINER + pinned search_path)
SELECT
  p.proname AS function_name,
  p.prosecdef AS is_security_definer,
  p.proconfig AS function_config
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
ORDER BY p.proname;

-- 7. Verify Storage buckets (all 4 buckets should have public = false)
SELECT
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types,
  created_at
FROM storage.buckets
WHERE id IN ('profile-images', 'learning-materials', 'worksheets-pdfs', 'teacher-resources')
ORDER BY id;

-- 8. Verify all 24 expected Edumate public tables are present
WITH expected_tables(table_name) AS (
  VALUES
    ('profiles'),
    ('classes'),
    ('class_members'),
    ('lesson_packs'),
    ('lesson_sections'),
    ('differentiated_activities'),
    ('lesson_sessions'),
    ('lesson_session_sections'),
    ('continuation_plans'),
    ('question_bank'),
    ('quizzes'),
    ('quiz_forms'),
    ('quiz_assignments'),
    ('quiz_attempts'),
    ('quiz_answers'),
    ('assignments'),
    ('notifications'),
    ('materials'),
    ('announcements'),
    ('attendance_records'),
    ('quiz_visibility_events'),
    ('ai_conversations'),
    ('ai_messages'),
    ('teacher_invites')
)
SELECT
  e.table_name,
  CASE WHEN t.tablename IS NOT NULL THEN 'OK' ELSE 'MISSING' END AS status,
  COALESCE(t.rowsecurity, false) AS rls_enabled
FROM expected_tables e
LEFT JOIN pg_tables t
  ON t.schemaname = 'public'
 AND t.tablename = e.table_name
ORDER BY e.table_name;

-- 9. Verify views in public schema (confirm security_invoker=true on teacher_quiz_performance)
SELECT
  c.relname AS view_name,
  c.reloptions AS view_options
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relkind = 'v'
ORDER BY c.relname;

-- 10. Verify triggers on public tables
SELECT
  event_object_table AS table_name,
  trigger_name,
  action_timing,
  event_manipulation
FROM information_schema.triggers
WHERE trigger_schema = 'public'
ORDER BY event_object_table, trigger_name;
