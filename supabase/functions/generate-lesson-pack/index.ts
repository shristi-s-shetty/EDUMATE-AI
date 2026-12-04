import { corsHeaders, errorResponse, jsonResponse } from '../_shared/cors.ts';
import { callOpenRouter, extractJson, requireAuth } from '../_shared/auth.ts';

interface LessonSectionOutput {
  id: string;
  title: string;
  duration_minutes: number;
  teacher_actions: string[];
  student_actions: string[];
  resources: string[];
  check_for_understanding: string;
}

interface LessonPackAIResponse {
  title: string;
  summary: string;
  learning_goals: string[];
  total_duration_minutes: number;
  sections: LessonSectionOutput[];
  differentiated_activities: {
    support: Record<string, unknown>;
    core: Record<string, unknown>;
    challenge: Record<string, unknown>;
  };
  materials: string[];
  exit_check: { question: string; expected_answer: string }[];
}

function validateLessonPack(raw: unknown, maxDuration: number): LessonPackAIResponse {
  if (!raw || typeof raw !== 'object') throw new Error('AI_SCHEMA_VALIDATION_FAILED');
  const obj = raw as Record<string, unknown>;

  if (typeof obj.title !== 'string' || !obj.title.trim()) throw new Error('AI_SCHEMA_VALIDATION_FAILED');
  if (!Array.isArray(obj.sections) || obj.sections.length === 0) throw new Error('AI_SCHEMA_VALIDATION_FAILED');
  if (!obj.differentiated_activities || typeof obj.differentiated_activities !== 'object') {
    throw new Error('AI_SCHEMA_VALIDATION_FAILED');
  }

  const diff = obj.differentiated_activities as Record<string, unknown>;
  for (const tier of ['support', 'core', 'challenge']) {
    if (!diff[tier] || typeof diff[tier] !== 'object') {
      throw new Error('AI_SCHEMA_VALIDATION_FAILED');
    }
  }

  let total = 0;
  for (const sec of obj.sections as Record<string, unknown>[]) {
    const mins = Number(sec.duration_minutes);
    if (!Number.isInteger(mins) || mins <= 0 || typeof sec.title !== 'string') {
      throw new Error('AI_SCHEMA_VALIDATION_FAILED');
    }
    total += mins;
  }

  if (total > maxDuration) {
    throw new Error('AI_SCHEMA_VALIDATION_FAILED');
  }

  return obj as unknown as LessonPackAIResponse;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const auth = await requireAuth(req);
    if (auth.role !== 'teacher') {
      return errorResponse('FORBIDDEN_ROLE', 'Only teachers can generate lesson packs.', 403);
    }

    const body = await req.json();
    const classId = String(body.class_id || '').trim();
    const subject = String(body.subject || '').trim();
    const topic = String(body.topic || '').trim();
    const educationLevel = String(body.education_level || '').trim();
    const abilityContext = String(body.ability_context || '').trim();
    const durationMinutes = Number(body.duration_minutes);
    const learningGoals = Array.isArray(body.learning_goals)
      ? body.learning_goals.map((g: unknown) => String(g).trim()).filter(Boolean)
      : [];

    if (!classId || !subject || !topic || !educationLevel || !abilityContext || learningGoals.length === 0) {
      return errorResponse('INVALID_INPUT', 'All lesson planner inputs and at least one learning goal are required.', 400);
    }
    if (!Number.isInteger(durationMinutes) || durationMinutes < 10 || durationMinutes > 240) {
      return errorResponse('INVALID_INPUT', 'Duration must be an integer between 10 and 240 minutes.', 400);
    }

    // Verify teacher owns the target class
    const { data: cls, error: clsErr } = await auth.supabase
      .from('classes')
      .select('id, teacher_id')
      .eq('id', classId)
      .eq('teacher_id', auth.userId)
      .single();

    if (clsErr || !cls) {
      return errorResponse('CLASS_ACCESS_DENIED', 'You do not own the selected class.', 403);
    }

    const systemPrompt = `You are Edumate AI, an educational planning assistant for teachers.
Create practical classroom materials from the teacher's inputs.
The teacher is the decision-maker. Your output is only a draft.
Use age-appropriate, clear language for the stated education level.
Keep support, core, and challenge activities aligned to exactly the same learning goals.
Respect the requested lesson duration; the sum of section duration_minutes MUST NOT exceed ${durationMinutes}.
Return ONLY valid JSON matching the schema:
{
  "title": string,
  "summary": string,
  "learning_goals": string[],
  "total_duration_minutes": number,
  "sections": [{"id": string, "title": string, "duration_minutes": integer, "teacher_actions": string[], "student_actions": string[], "resources": string[], "check_for_understanding": string}],
  "differentiated_activities": {
    "support": {"learning_goal_refs": number[], "instructions": string, "scaffolds": string[], "task": string, "success_criteria": string[]},
    "core": {"learning_goal_refs": number[], "instructions": string, "scaffolds": string[], "task": string, "success_criteria": string[]},
    "challenge": {"learning_goal_refs": number[], "instructions": string, "scaffolds": string[], "task": string, "success_criteria": string[]}
  },
  "materials": string[],
  "exit_check": [{"question": string, "expected_answer": string}]
}`;

    const userPrompt = `Prepare a lesson pack using these inputs:
Subject: ${subject}
Topic: ${topic}
Learning goals: ${JSON.stringify(learningGoals)}
Education level: ${educationLevel}
Student ability context: ${abilityContext}
Available duration: ${durationMinutes} minutes`;

    const rawText = await callOpenRouter(systemPrompt, userPrompt, { jsonMode: true, temperature: 0.35 });
    const parsed = validateLessonPack(extractJson(rawText), durationMinutes);

    // Save draft lesson_pack (never approved/published by AI)
    const { data: pack, error: packErr } = await auth.supabase
      .from('lesson_packs')
      .insert({
        class_id: classId,
        teacher_id: auth.userId,
        subject,
        topic,
        learning_goals: learningGoals,
        education_level: educationLevel,
        ability_context: abilityContext,
        planned_duration_minutes: durationMinutes,
        lesson_plan: parsed,
        status: 'draft',
      })
      .select('*')
      .single();

    if (packErr || !pack) {
      return errorResponse('DATABASE_SAVE_FAILED', packErr?.message || 'Failed to save draft lesson pack.', 500);
    }

    // Save normalized sections
    const sectionRows = parsed.sections.map((s, idx) => ({
      lesson_pack_id: pack.id,
      title: s.title,
      description: s.check_for_understanding || '',
      sequence_no: idx + 1,
      planned_minutes: Number(s.duration_minutes),
      is_completed: false,
    }));

    const { error: secErr } = await auth.supabase.from('lesson_sections').insert(sectionRows);
    if (secErr) {
      return errorResponse('DATABASE_SAVE_FAILED', secErr.message, 500);
    }

    // Save Support / Core / Challenge tiers
    const activityRows = (['support', 'core', 'challenge'] as const).map((tier) => ({
      lesson_pack_id: pack.id,
      tier,
      learning_goal_refs: (parsed.differentiated_activities[tier].learning_goal_refs as unknown[]) || [0],
      content: parsed.differentiated_activities[tier],
    }));

    const { error: actErr } = await auth.supabase.from('differentiated_activities').insert(activityRows);
    if (actErr) {
      return errorResponse('DATABASE_SAVE_FAILED', actErr.message, 500);
    }

    return jsonResponse({ lesson_pack: pack }, 201);
  } catch (err) {
    const code = err instanceof Error ? err.message : 'UNKNOWN_ERROR';
    const status =
      code === 'UNAUTHENTICATED' ? 401 :
      code === 'AI_RATE_LIMITED' ? 429 :
      code === 'AI_PROVIDER_UNAVAILABLE' ? 503 : 422;
    return errorResponse(code, `Lesson pack generation failed: ${code}`, status);
  }
});
