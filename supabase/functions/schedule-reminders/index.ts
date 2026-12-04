import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';
import { corsHeaders, errorResponse, jsonResponse } from '../_shared/cors.ts';

// Scheduled server-side Edge Function to generate 72h & 48h due-date reminders.
// Requires SUPABASE_SERVICE_ROLE_KEY in Edge Function secrets (NEVER expose to frontend).
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!supabaseUrl || !serviceKey) {
    return errorResponse('UNCONFIGURED_SERVER', 'Missing Supabase service credentials.', 500);
  }

  const admin = createClient(supabaseUrl, serviceKey);
  const now = new Date();
  const offsets = [72, 48] as const;
  let inserted = 0;

  try {
    // 1. Check published quizzes with due_at in the next 72 hours
    const maxHorizon = new Date(now.getTime() + 72 * 3600 * 1000).toISOString();
    const { data: quizzes } = await admin
      .from('quizzes')
      .select('id, class_id, title, due_at')
      .eq('status', 'published')
      .not('due_at', 'is', null)
      .gte('due_at', now.toISOString())
      .lte('due_at', maxHorizon);

    for (const quiz of quizzes || []) {
      const dueMs = new Date(quiz.due_at).getTime();
      const { data: members } = await admin
        .from('class_members')
        .select('student_id')
        .eq('class_id', quiz.class_id)
        .eq('status', 'active');

      for (const offset of offsets) {
        const triggerTime = new Date(dueMs - offset * 3600 * 1000);
        if (triggerTime <= now) {
          for (const m of members || []) {
            const { error } = await admin.from('notifications').upsert(
              {
                user_id: m.student_id,
                related_type: 'quiz',
                related_id: quiz.id,
                reminder_offset_hours: offset,
                title: `Quiz due in ${offset} hours`,
                message: `${quiz.title} is due at ${quiz.due_at}.`,
                scheduled_for: triggerTime.toISOString(),
                sent_at: now.toISOString(),
              },
              { onConflict: 'user_id,related_type,related_id,reminder_offset_hours', ignoreDuplicates: true }
            );
            if (!error) inserted += 1;
          }
        }
      }
    }

    // 2. Check published assignments with due_at in the next 72 hours
    const { data: assignments } = await admin
      .from('assignments')
      .select('id, class_id, title, due_at')
      .eq('status', 'published')
      .gte('due_at', now.toISOString())
      .lte('due_at', maxHorizon);

    for (const item of assignments || []) {
      const dueMs = new Date(item.due_at).getTime();
      const { data: members } = await admin
        .from('class_members')
        .select('student_id')
        .eq('class_id', item.class_id)
        .eq('status', 'active');

      for (const offset of offsets) {
        const triggerTime = new Date(dueMs - offset * 3600 * 1000);
        if (triggerTime <= now) {
          for (const m of members || []) {
            const { error } = await admin.from('notifications').upsert(
              {
                user_id: m.student_id,
                related_type: 'assignment',
                related_id: item.id,
                reminder_offset_hours: offset,
                title: `Assignment due in ${offset} hours`,
                message: `${item.title} is due at ${item.due_at}.`,
                scheduled_for: triggerTime.toISOString(),
                sent_at: now.toISOString(),
              },
              { onConflict: 'user_id,related_type,related_id,reminder_offset_hours', ignoreDuplicates: true }
            );
            if (!error) inserted += 1;
          }
        }
      }
    }

    return jsonResponse({ ok: true, reminders_processed: inserted });
  } catch (err) {
    return errorResponse('DATABASE_SAVE_FAILED', err instanceof Error ? err.message : 'Reminder error', 500);
  }
});
