import { corsHeaders, errorResponse, jsonResponse } from '../_shared/cors.ts';
import { callOpenRouter, extractJson, requireAuth } from '../_shared/auth.ts';

interface QuizFormQuestion {
  id: string;
  type: 'mcq' | 'true_false';
  prompt: string;
  options: string[];
  correct_option: number;
  explanation: string;
  learning_goal_ref: number;
}

interface QuizFormsAIResponse {
  title: string;
  forms: {
    form_code: 'A' | 'B' | 'C';
    questions: QuizFormQuestion[];
  }[];
}

function validateQuizForms(raw: unknown): QuizFormsAIResponse {
  if (!raw || typeof raw !== 'object') throw new Error('AI_SCHEMA_VALIDATION_FAILED');
  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.forms) || obj.forms.length !== 3) {
    throw new Error('AI_SCHEMA_VALIDATION_FAILED');
  }

  const seen = new Set<string>();
  for (const form of obj.forms as Record<string, unknown>[]) {
    const code = String(form.form_code || '');
    if (!['A', 'B', 'C'].includes(code) || seen.has(code)) {
      throw new Error('AI_SCHEMA_VALIDATION_FAILED');
    }
    seen.add(code);

    if (!Array.isArray(form.questions) || form.questions.length !== 10) {
      throw new Error('AI_SCHEMA_VALIDATION_FAILED');
    }

    for (const q of form.questions as Record<string, unknown>[]) {
      if (typeof q.prompt !== 'string' || !q.prompt.trim()) throw new Error('AI_SCHEMA_VALIDATION_FAILED');
      if (!['mcq', 'true_false'].includes(String(q.type))) throw new Error('AI_SCHEMA_VALIDATION_FAILED');
      if (!Array.isArray(q.options) || q.options.length < 2) throw new Error('AI_SCHEMA_VALIDATION_FAILED');
      const idx = Number(q.correct_option);
      if (!Number.isInteger(idx) || idx < 0 || idx >= q.options.length) {
        throw new Error('AI_SCHEMA_VALIDATION_FAILED');
      }
    }
  }

  return obj as unknown as QuizFormsAIResponse;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const auth = await requireAuth(req);
    if (auth.role !== 'teacher') {
      return errorResponse('FORBIDDEN_ROLE', 'Only teachers can generate quizzes.', 403);
    }

    const body = await req.json();
    const classId = String(body.class_id || '').trim();
    const title = String(body.title || '').trim();
    const subject = String(body.subject || '').trim();
    const topic = String(body.topic || '').trim();
    const educationLevel = String(body.education_level || '').trim();
    const difficulty = String(body.difficulty || 'intermediate').toLowerCase();
    const dueAt = body.due_at ? String(body.due_at) : null;
    const timeLimitMinutes = body.time_limit_minutes ? Number(body.time_limit_minutes) : null;
    const learningGoals = Array.isArray(body.learning_goals)
      ? body.learning_goals.map((g: unknown) => String(g).trim()).filter(Boolean)
      : [];

    if (!classId || !title || !topic || learningGoals.length === 0) {
      return errorResponse('INVALID_INPUT', 'Class, title, topic, and at least one learning goal are required.', 400);
    }
    if (!['beginner', 'intermediate', 'advanced', 'mixed'].includes(difficulty)) {
      return errorResponse('INVALID_INPUT', 'Invalid quiz difficulty.', 400);
    }

    const { data: cls, error: clsErr } = await auth.supabase
      .from('classes')
      .select('id, teacher_id')
      .eq('id', classId)
      .eq('teacher_id', auth.userId)
      .single();

    if (clsErr || !cls) {
      return errorResponse('CLASS_ACCESS_DENIED', 'You do not own the selected class.', 403);
    }

    const systemPrompt = `Create three equivalent quiz forms: A, B, and C.
Each form MUST contain exactly 10 objective questions.
All forms assess the same topic and learning goals with comparable coverage and intended difficulty.
Difficulty (${difficulty}) applies independently to all three forms; A/B/C are NOT difficulty tiers.
Use only types "mcq" (4 options) and "true_false" (["True", "False"]).
Return ONLY valid JSON:
{
  "title": string,
  "forms": [
    {
      "form_code": "A",
      "questions": [
        {
          "id": "A1",
          "type": "mcq",
          "prompt": string,
          "options": string[],
          "correct_option": integer,
          "explanation": string,
          "learning_goal_ref": integer
        }
      ]
    },
    { "form_code": "B", "questions": [...] },
    { "form_code": "C", "questions": [...] }
  ]
}`;

    const userPrompt = `Difficulty: ${difficulty}
Education level: ${educationLevel || 'Secondary'}
Subject: ${subject || 'General'}
Topic: ${topic}
Learning goals: ${JSON.stringify(learningGoals)}`;

    const rawText = await callOpenRouter(systemPrompt, userPrompt, { jsonMode: true, temperature: 0.4 });
    const parsed = validateQuizForms(extractJson(rawText));

    // Save quiz as draft
    const { data: quiz, error: quizErr } = await auth.supabase
      .from('quizzes')
      .insert({
        class_id: classId,
        teacher_id: auth.userId,
        title,
        topic,
        learning_goals: learningGoals,
        difficulty,
        status: 'draft',
        due_at: dueAt,
        time_limit_minutes: timeLimitMinutes,
      })
      .select('*')
      .single();

    if (quizErr || !quiz) {
      return errorResponse('DATABASE_SAVE_FAILED', quizErr?.message || 'Failed to save draft quiz.', 500);
    }

    const formRows = parsed.forms.map((form) => ({
      quiz_id: quiz.id,
      form_code: form.form_code,
      questions: form.questions.map((q, idx) => ({
        ...q,
        id: q.id || `${form.form_code}${idx + 1}`,
      })),
    }));

    const { error: formsErr } = await auth.supabase.from('quiz_forms').insert(formRows);
    if (formsErr) {
      return errorResponse('DATABASE_SAVE_FAILED', formsErr.message, 500);
    }

    return jsonResponse({ quiz }, 201);
  } catch (err) {
    const code = err instanceof Error ? err.message : 'UNKNOWN_ERROR';
    const status =
      code === 'UNAUTHENTICATED' ? 401 :
      code === 'AI_RATE_LIMITED' ? 429 :
      code === 'AI_PROVIDER_UNAVAILABLE' ? 503 : 422;
    return errorResponse(code, `Quiz generation failed: ${code}`, status);
  }
});
