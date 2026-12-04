import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

export interface AuthContext {
  userId: string;
  role: 'teacher' | 'student';
  displayName: string;
  supabase: ReturnType<typeof createClient>;
}

export async function requireAuth(req: Request): Promise<AuthContext> {
  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY');
  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error('UNCONFIGURED_SUPABASE');
  }

  const authHeader = req.headers.get('Authorization');
  if (!authHeader) {
    throw new Error('UNAUTHENTICATED');
  }

  const supabase = createClient(supabaseUrl, supabaseAnonKey, {
    global: { headers: { Authorization: authHeader } },
  });

  const { data: userData, error: userErr } = await supabase.auth.getUser();
  if (userErr || !userData?.user) {
    throw new Error('UNAUTHENTICATED');
  }

  const { data: profile, error: profErr } = await supabase
    .from('profiles')
    .select('id, role, display_name')
    .eq('id', userData.user.id)
    .single();

  if (profErr || !profile) {
    throw new Error('UNAUTHENTICATED');
  }

  return {
    userId: profile.id,
    role: profile.role as 'teacher' | 'student',
    displayName: profile.display_name,
    supabase,
  };
}

export async function callOpenRouter(
  systemPrompt: string,
  userPrompt: string,
  options?: { jsonMode?: boolean; temperature?: number }
): Promise<string> {
  const apiKey = Deno.env.get('OPENROUTER_API_KEY');
  if (!apiKey) {
    throw new Error('AI_PROVIDER_UNAVAILABLE');
  }

  const model = Deno.env.get('OPENROUTER_MODEL') || 'google/gemini-2.0-flash-001';
  const payload: Record<string, unknown> = {
    model,
    temperature: options?.temperature ?? 0.4,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ],
  };

  if (options?.jsonMode) {
    payload.response_format = { type: 'json_object' };
  }

  const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      'HTTP-Referer': Deno.env.get('SITE_URL') || 'https://edumate.local',
      'X-Title': 'Edumate AI',
    },
    body: JSON.stringify(payload),
  });

  if (res.status === 429) {
    throw new Error('AI_RATE_LIMITED');
  }
  if (!res.ok) {
    throw new Error('AI_PROVIDER_UNAVAILABLE');
  }

  const data = await res.json();
  const content = data?.choices?.[0]?.message?.content;
  if (typeof content !== 'string' || !content.trim()) {
    throw new Error('AI_INVALID_JSON');
  }

  return content.trim();
}

export function extractJson(raw: string): unknown {
  const cleaned = raw
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
  return JSON.parse(cleaned);
}
