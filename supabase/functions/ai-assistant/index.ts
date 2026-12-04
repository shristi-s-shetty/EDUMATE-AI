import { corsHeaders, errorResponse, jsonResponse } from '../_shared/cors.ts';
import { callOpenRouter, extractJson, requireAuth } from '../_shared/auth.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const auth = await requireAuth(req);
    const body = await req.json();

    const message = String(body.message || '').trim();
    const mode = body.mode === 'research' ? 'research' : 'chat';
    const contextType = String(body.context_type || (mode === 'research' ? 'research' : 'general'));
    const classId = body.class_id ? String(body.class_id) : null;
    const lessonPackId = body.lesson_pack_id ? String(body.lesson_pack_id) : null;
    let conversationId = body.conversation_id ? String(body.conversation_id) : null;

    if (!message || message.length > 4000) {
      return errorResponse('INVALID_INPUT', 'Message must be between 1 and 4000 characters.', 400);
    }

    if (mode === 'research' && auth.role !== 'teacher') {
      return errorResponse('FORBIDDEN_ROLE', 'Research assistant is available to teacher accounts.', 403);
    }

    // Create conversation if not provided
    if (!conversationId) {
      const { data: conv, error: convErr } = await auth.supabase
        .from('ai_conversations')
        .insert({
          user_id: auth.userId,
          user_role: auth.role,
          class_id: classId,
          lesson_pack_id: lessonPackId,
          context_type: contextType,
          title: message.slice(0, 60),
        })
        .select('id')
        .single();

      if (convErr || !conv) {
        return errorResponse('DATABASE_SAVE_FAILED', convErr?.message || 'Could not create conversation.', 500);
      }
      conversationId = conv.id;
    }

    // Store user message
    const { error: userMsgErr } = await auth.supabase.from('ai_messages').insert({
      conversation_id: conversationId,
      user_id: auth.userId,
      sender_role: 'user',
      content: message,
    });
    if (userMsgErr) {
      return errorResponse('DATABASE_SAVE_FAILED', userMsgErr.message, 500);
    }

    // Non-identifying context only (never send student names or grades)
    let contextSummary = `User role: ${auth.role}.`;
    if (classId) {
      const { data: cls } = await auth.supabase
        .from('classes')
        .select('subject, education_level, name')
        .eq('id', classId)
        .maybeSingle();
      if (cls) {
        contextSummary += ` Class subject: ${cls.subject}, level: ${cls.education_level}.`;
      }
    }

    let replyText = '';
    let sources: { title: string; url: string; publisher?: string }[] = [];

    if (mode === 'research') {
      const systemPrompt = `You are Edumate AI's teacher research assistant.
Provide a concise pedagogical summary for the teacher's question.
Do NOT invent fake citations or unverified URLs. Only include verified public reference URLs if certain; otherwise return an empty sources array.
Return ONLY valid JSON:
{
  "summary": string,
  "sources": [{"title": string, "url": string, "publisher": string}],
  "verification_note": "Check sources and curriculum fit before using this material."
}`;
      const raw = await callOpenRouter(systemPrompt, `${contextSummary}\nQuestion: ${message}`, {
        jsonMode: true,
        temperature: 0.3,
      });
      const parsed = extractJson(raw) as Record<string, unknown>;
      replyText = `${String(parsed.summary || '')}\n\nVerification note: ${String(
        parsed.verification_note || 'Check sources and curriculum fit before using this material.'
      )}`;
      if (Array.isArray(parsed.sources)) {
        sources = parsed.sources as { title: string; url: string; publisher?: string }[];
      }
    } else {
      const roleGuidance =
        auth.role === 'teacher'
          ? 'Help the teacher plan lessons, scaffolds, formative checks, and continuation pacing. Remind them drafts require teacher approval.'
          : 'Help the student understand concepts with clear step-by-step explanations and hints. Never give away quiz answer keys.';
      const systemPrompt = `You are Edumate AI, an educational assistant. ${roleGuidance} ${contextSummary} Keep responses concise and well-structured.`;
      replyText = await callOpenRouter(systemPrompt, message, { jsonMode: false, temperature: 0.45 });
    }

    const { data: savedReply, error: replyErr } = await auth.supabase
      .from('ai_messages')
      .insert({
        conversation_id: conversationId,
        user_id: auth.userId,
        sender_role: 'assistant',
        content: replyText,
        sources,
      })
      .select('*')
      .single();

    if (replyErr) {
      return errorResponse('DATABASE_SAVE_FAILED', replyErr.message, 500);
    }

    return jsonResponse({
      conversation_id: conversationId,
      message: savedReply,
      sources,
    });
  } catch (err) {
    const code = err instanceof Error ? err.message : 'UNKNOWN_ERROR';
    const status =
      code === 'UNAUTHENTICATED' ? 401 :
      code === 'AI_RATE_LIMITED' ? 429 :
      code === 'AI_PROVIDER_UNAVAILABLE' ? 503 : 500;
    return errorResponse(code, `AI Assistant error: ${code}`, status);
  }
});
