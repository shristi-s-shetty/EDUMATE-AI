-- ============================================================================
-- Edumate AI — Sample Demo Data (Dev / Staging Only)
-- File: supabase/seed_sample_data.sql
--
-- Creates:
--   * 1 teacher (Demo Teacher)
--   * 1 class (Biology 10A, join_code = 'BIO10A7K')
--   * 2 students (Amina Patel, Lucas Rivera)
--   * 1 published lesson_pack (Photosynthesis) + 3 lesson_sections +
--     3 differentiated_activities (support, core, challenge)
--   * 1 lesson_session + lesson_session_sections + 1 draft continuation_plan
--   * 10 question_bank items + 1 published quiz with Forms A, B, C (10 questions each)
--   * 1 quiz_assignment + 1 graded quiz_attempt with 10 quiz_answers
--   * 1 published assignment + sample notifications (72h/48h reminders)
--
-- NOTE: Run AFTER supabase/migrations/001_initial_schema.sql.
--       Do NOT run against a production database.
-- ============================================================================

BEGIN;

DO $$
DECLARE
  v_teacher_id   uuid := '11111111-1111-4111-8111-111111111111';
  v_student1_id  uuid := '22222222-2222-4222-8222-222222222222';
  v_student2_id  uuid := '33333333-3333-4333-8333-333333333333';

  v_class_id     uuid := '22222222-2222-4222-8222-222222222223';
  v_pack_id      uuid := '33333333-3333-4333-8333-333333333334';
  v_sec1_id      uuid := '33333333-3333-4333-8333-000000000001';
  v_sec2_id      uuid := '33333333-3333-4333-8333-000000000002';
  v_sec3_id      uuid := '33333333-3333-4333-8333-000000000003';
  v_session_id   uuid := '44444444-4444-4444-8444-000000000001';
  v_cont_id      uuid := '44444444-4444-4444-8444-000000000002';

  v_quiz_id      uuid := '55555555-5555-4555-8555-555555555551';
  v_form_a_id    uuid := '55555555-5555-4555-8555-55555555550a';
  v_form_b_id    uuid := '55555555-5555-4555-8555-55555555550b';
  v_form_c_id    uuid := '55555555-5555-4555-8555-55555555550c';
  v_qa_id        uuid := '66666666-6666-4666-8666-666666666661';
  v_attempt_id   uuid := '77777777-7777-4777-8777-777777777771';
  v_assign_id    uuid := '88888888-8888-4888-8888-888888888881';

  v_code         text;
  v_idx          integer;
  v_questions    jsonb;
  v_form_id      uuid;
BEGIN
  -- 1. Synthetic auth.users rows (empty password => login disabled)
  INSERT INTO auth.users (
    id, instance_id, aud, role, email, encrypted_password,
    email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at
  )
  VALUES
    (
      v_teacher_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
      'demo.teacher@edumate.test', '', now(),
      '{"provider":"email","providers":["email"]}'::jsonb,
      '{"role":"teacher","display_name":"Demo Teacher"}'::jsonb,
      now(), now()
    ),
    (
      v_student1_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
      'amina.patel@edumate.test', '', now(),
      '{"provider":"email","providers":["email"]}'::jsonb,
      '{"role":"student","display_name":"Amina Patel (Sample)"}'::jsonb,
      now(), now()
    ),
    (
      v_student2_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
      'lucas.rivera@edumate.test', '', now(),
      '{"provider":"email","providers":["email"]}'::jsonb,
      '{"role":"student","display_name":"Lucas Rivera (Sample)"}'::jsonb,
      now(), now()
    )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.profiles (id, display_name, role)
  VALUES
    (v_teacher_id,  'Demo Teacher',          'teacher'),
    (v_student1_id, 'Amina Patel (Sample)',  'student'),
    (v_student2_id, 'Lucas Rivera (Sample)', 'student')
  ON CONFLICT (id) DO UPDATE
    SET display_name = EXCLUDED.display_name,
        role = EXCLUDED.role;

  -- 2. Class
  INSERT INTO public.classes (
    id, teacher_id, name, subject, education_level, description, join_code, is_active
  )
  VALUES (
    v_class_id, v_teacher_id,
    'Biology 10A', 'Biology', 'Secondary',
    'Core secondary biology class covering cellular processes and ecology.',
    'BIO10A7K', true
  )
  ON CONFLICT (id) DO NOTHING;

  -- 3. Class members
  INSERT INTO public.class_members (class_id, student_id, status)
  VALUES
    (v_class_id, v_student1_id, 'active'),
    (v_class_id, v_student2_id, 'active')
  ON CONFLICT (class_id, student_id) DO NOTHING;

  -- 4. Lesson pack (draft -> approved -> published)
  INSERT INTO public.lesson_packs (
    id, class_id, teacher_id, subject, topic, learning_goals,
    education_level, ability_context, planned_duration_minutes, lesson_plan, status
  )
  VALUES (
    v_pack_id, v_class_id, v_teacher_id,
    'Biology', 'Photosynthesis',
    '["Explain how plants use light energy", "Identify the inputs and outputs of photosynthesis"]'::jsonb,
    'Secondary', 'Mixed prior knowledge; some learners need vocabulary support', 40,
    '{"title":"Introduction to Photosynthesis","summary":"Overview of light energy, inputs, and outputs.","total_duration_minutes":40}'::jsonb,
    'draft'
  )
  ON CONFLICT (id) DO NOTHING;

  -- 5. Lesson sections
  INSERT INTO public.lesson_sections (
    id, lesson_pack_id, title, description, sequence_no, planned_minutes, is_completed
  )
  VALUES
    (v_sec1_id, v_pack_id, 'Starter: What do plants need?', 'Recall prompt with plant image.', 1, 5, true),
    (v_sec2_id, v_pack_id, 'Core Explanation: Inputs & Outputs', 'Word equation and chloroplast role.', 2, 20, true),
    (v_sec3_id, v_pack_id, 'Guided Practice & Exit Check', 'Tiered worksheet and 2-question check.', 3, 15, false)
  ON CONFLICT (lesson_pack_id, sequence_no) DO NOTHING;

  -- 6. Differentiated activities (Support, Core, Challenge)
  INSERT INTO public.differentiated_activities (lesson_pack_id, tier, learning_goal_refs, content)
  VALUES
    (
      v_pack_id, 'support', '[0, 1]'::jsonb,
      '{"instructions":"Use a labelled diagram and word bank.","scaffolds":["Word bank","Sentence starter"],"task":"Label the inputs and outputs."}'::jsonb
    ),
    (
      v_pack_id, 'core', '[0, 1]'::jsonb,
      '{"instructions":"Complete the standard explanation task.","scaffolds":[],"task":"Explain the process using a diagram."}'::jsonb
    ),
    (
      v_pack_id, 'challenge', '[0, 1]'::jsonb,
      '{"instructions":"Apply the concept to a new situation.","scaffolds":[],"task":"Predict how reduced light affects photosynthesis and justify your answer."}'::jsonb
    )
  ON CONFLICT (lesson_pack_id, tier) DO NOTHING;

  -- Explicitly approve then publish lesson pack
  UPDATE public.lesson_packs
  SET status = 'approved', approved_by = v_teacher_id, approved_at = now()
  WHERE id = v_pack_id AND status = 'draft';

  UPDATE public.lesson_packs
  SET status = 'published'
  WHERE id = v_pack_id AND status = 'approved';

  -- 7. Lesson session + section completion + continuation plan
  INSERT INTO public.lesson_sessions (
    id, lesson_pack_id, teacher_id, session_date, remaining_minutes, notes
  )
  VALUES (
    v_session_id, v_pack_id, v_teacher_id, current_date, 15,
    'Finished starter and explanation; carry Guided Practice & Exit Check to next class.'
  )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.lesson_session_sections (lesson_session_id, lesson_section_id, completion_status)
  VALUES
    (v_session_id, v_sec1_id, 'completed'),
    (v_session_id, v_sec2_id, 'completed'),
    (v_session_id, v_sec3_id, 'unfinished')
  ON CONFLICT (lesson_session_id, lesson_section_id) DO NOTHING;

  INSERT INTO public.continuation_plans (
    id, lesson_pack_id, teacher_id, source_session_id, next_session_date,
    available_minutes, schedule, status
  )
  VALUES (
    v_cont_id, v_pack_id, v_teacher_id, v_session_id, current_date + 1,
    20,
    '[{"section_title":"Guided Practice & Exit Check","planned_minutes":15,"overflow":false}]'::jsonb,
    'draft'
  )
  ON CONFLICT (id) DO NOTHING;

  -- 8. Question bank sample item
  INSERT INTO public.question_bank (
    teacher_id, subject, topic, learning_goal, difficulty, question_type,
    prompt, options, correct_answer, explanation
  )
  VALUES (
    v_teacher_id, 'Biology', 'Photosynthesis', 'Identify the inputs and outputs of photosynthesis',
    'intermediate', 'mcq',
    'Which gas do plants take in for photosynthesis?',
    '["Oxygen", "Carbon dioxide", "Nitrogen", "Hydrogen"]'::jsonb,
    '1'::jsonb,
    'Carbon dioxide is one of the inputs required for photosynthesis.'
  );

  -- 9. Quiz (draft -> 3 forms A/B/C with 10 questions each -> approved -> published)
  INSERT INTO public.quizzes (
    id, class_id, teacher_id, title, topic, learning_goals,
    difficulty, status, due_at, time_limit_minutes, show_results_after_submission
  )
  VALUES (
    v_quiz_id, v_class_id, v_teacher_id,
    'Photosynthesis Check', 'Photosynthesis',
    '["Identify the inputs and outputs of photosynthesis", "Explain how plants use light energy"]'::jsonb,
    'intermediate', 'draft', now() + interval '5 days', 15, true
  )
  ON CONFLICT (id) DO NOTHING;

  FOREACH v_code IN ARRAY ARRAY['A', 'B', 'C'] LOOP
    v_form_id := CASE v_code
      WHEN 'A' THEN v_form_a_id
      WHEN 'B' THEN v_form_b_id
      ELSE v_form_c_id
    END;

    v_questions := '[]'::jsonb;
    FOR v_idx IN 1..10 LOOP
      v_questions := v_questions || jsonb_build_array(
        jsonb_build_object(
          'id', format('%s%s', v_code, v_idx),
          'type', 'mcq',
          'prompt', format('[Form %s Q%s] Which input or product matches photosynthesis step %s?', v_code, v_idx, v_idx),
          'options', jsonb_build_array('Oxygen', 'Carbon dioxide', 'Nitrogen', 'Helium'),
          'correct_option', 1,
          'learning_goal_ref', (v_idx % 2),
          'explanation', 'Plants take in carbon dioxide as an input for photosynthesis.'
        )
      );
    END LOOP;

    INSERT INTO public.quiz_forms (id, quiz_id, form_code, questions)
    VALUES (v_form_id, v_quiz_id, v_code, v_questions)
    ON CONFLICT (quiz_id, form_code) DO NOTHING;
  END LOOP;

  UPDATE public.quizzes
  SET status = 'approved', approved_by = v_teacher_id, approved_at = now()
  WHERE id = v_quiz_id AND status = 'draft';

  UPDATE public.quizzes
  SET status = 'published'
  WHERE id = v_quiz_id AND status = 'approved';

  -- 10. Quiz assignment + 1 graded attempt for Student 1 (Form A, 9/10)
  INSERT INTO public.quiz_assignments (
    id, quiz_id, class_id, form_assignment_mode, is_open
  )
  VALUES (
    v_qa_id, v_quiz_id, v_class_id, 'rotating_forms', true
  )
  ON CONFLICT (quiz_id, class_id) DO NOTHING;

  INSERT INTO public.quiz_attempts (
    id, quiz_assignment_id, quiz_form_id, student_id,
    started_at, submitted_at, score, max_score, status, visibility_warning_count
  )
  VALUES (
    v_attempt_id, v_qa_id, v_form_a_id, v_student1_id,
    now() - interval '20 minutes', now() - interval '10 minutes',
    9, 10, 'graded', 0
  )
  ON CONFLICT (quiz_assignment_id, student_id) DO NOTHING;

  FOR v_idx IN 1..10 LOOP
    INSERT INTO public.quiz_answers (attempt_id, question_id, answer, is_correct)
    VALUES (
      v_attempt_id,
      format('A%s', v_idx),
      CASE WHEN v_idx = 10 THEN '0'::jsonb ELSE '1'::jsonb END,
      (v_idx <> 10)
    )
    ON CONFLICT (attempt_id, question_id) DO NOTHING;
  END LOOP;

  -- 11. Sample assignment & notifications (72h/48h due reminders)
  INSERT INTO public.assignments (
    id, class_id, teacher_id, title, instructions, due_at, status
  )
  VALUES (
    v_assign_id, v_class_id, v_teacher_id,
    'Labelled Photosynthesis Diagram',
    'Draw and label inputs and outputs of photosynthesis.',
    now() + interval '4 days', 'published'
  )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.notifications (
    user_id, related_type, related_id, reminder_offset_hours, title, message, scheduled_for, sent_at
  )
  VALUES
    (
      v_student2_id, 'quiz', v_quiz_id, 72,
      'Quiz due in 72 hours',
      'Photosynthesis Check is due in 72 hours.',
      now() + interval '2 days', NULL
    ),
    (
      v_student2_id, 'quiz', v_quiz_id, 48,
      'Quiz due in 48 hours',
      'Photosynthesis Check is due in 48 hours.',
      now() + interval '3 days', NULL
    )
  ON CONFLICT DO NOTHING;
END $$;

COMMIT;
