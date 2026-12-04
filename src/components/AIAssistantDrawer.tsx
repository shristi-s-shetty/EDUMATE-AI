import React, { useEffect, useState } from 'react';
import { BookOpen, MessageSquare, Plus, Send, X } from 'lucide-react';
import { useAuth } from '../app/AuthContext';
import { supabase } from '../lib/supabase';
import type { Json } from '../types/database';

interface AiSource {
  title: string;
  url: string;
  publisher?: string;
}

interface ChatMsg {
  id: string;
  sender_role: 'user' | 'assistant' | 'system';
  content: string;
  sources?: AiSource[];
}

interface ConversationSummary {
  id: string;
  title: string;
  context_type: string;
}

export const AIAssistantDrawer: React.FC<{
  open: boolean;
  onClose: () => void;
}> = ({ open, onClose }) => {
  const { profile, isDemoMode } = useAuth();
  const [mode, setMode] = useState<'chat' | 'research'>('chat');
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadConversations = async () => {
    if (isDemoMode || !supabase || !profile) return;
    const { data } = await supabase
      .from('ai_conversations')
      .select('id, title, context_type')
      .eq('user_id', profile.id)
      .order('updated_at', { ascending: false })
      .limit(12);
    if (data) setConversations(data);
  };

  const loadMessages = async (convId: string) => {
    if (isDemoMode || !supabase) return;
    const { data } = await supabase
      .from('ai_messages')
      .select('id, sender_role, content, sources')
      .eq('conversation_id', convId)
      .order('created_at', { ascending: true });
    if (data) {
      setMessages(
        data.map((m) => ({
          id: m.id,
          sender_role: m.sender_role,
          content: m.content,
          sources: Array.isArray(m.sources) ? (m.sources as unknown as AiSource[]) : [],
        }))
      );
    }
  };

  useEffect(() => {
    if (open) void loadConversations();
  }, [open, profile?.id, isDemoMode]);

  useEffect(() => {
    if (activeConvId) void loadMessages(activeConvId);
  }, [activeConvId]);

  if (!open) return null;

  const startNewChat = () => {
    setActiveConvId(null);
    setMessages([]);
    setError(null);
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const promptText = input.trim();
    if (!promptText || sending) return;
    setError(null);
    setSending(true);

    const tempUserMsg: ChatMsg = {
      id: `local-${Date.now()}`,
      sender_role: 'user',
      content: promptText,
    };
    setMessages((prev) => [...prev, tempUserMsg]);
    setInput('');

    try {
      if (isDemoMode || !supabase) {
        const reply: ChatMsg = {
          id: `demo-${Date.now()}`,
          sender_role: 'assistant',
          content:
            mode === 'research'
              ? `[Demo Sample Research Reply]\nSummary for "${promptText}": Focus on visual models, retrieval checks, and scaffolded examples aligned to shared learning goals.\n\nVerification note: Check sources and curriculum fit before using this material. Connect live Supabase + OpenRouter Edge Function for live AI responses.`
              : `[Demo Sample Assistant]\nHere is a classroom-ready suggestion for "${promptText}": break the concept into a 5-minute warm-up, guided practice, and quick exit check. Connect your live Supabase Edge Function (ai-assistant) for live LLM responses.`,
          sources: [],
        };
        setMessages((prev) => [...prev, reply]);
        return;
      }

      const { data, error: fnErr } = await supabase.functions.invoke('ai-assistant', {
        body: {
          conversation_id: activeConvId,
          message: promptText,
          mode,
          context_type: mode === 'research' ? 'research' : 'general',
        },
      });

      if (fnErr || !data?.message) {
        throw new Error(
          fnErr?.message || 'AI Assistant Edge Function is not deployed yet or OPENROUTER_API_KEY is missing.'
        );
      }

      if (data.conversation_id && data.conversation_id !== activeConvId) {
        setActiveConvId(data.conversation_id);
        void loadConversations();
      }

      const replyMsg = data.message as { id: string; content: string; sources?: Json };
      setMessages((prev) => [
        ...prev,
        {
          id: replyMsg.id,
          sender_role: 'assistant',
          content: replyMsg.content,
          sources: Array.isArray(data.sources) ? data.sources : [],
        },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach AI Assistant.');
    } finally {
      setSending(false);
    }
  };

  return (
    <aside className="ai-drawer" aria-label="Edumate AI Assistant">
      <div
        style={{
          padding: '0.8rem 1rem',
          borderBottom: '1px solid var(--border)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.5rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
          <MessageSquare size={18} color="#2563eb" />
          <strong>Edumate AI Assistant</strong>
        </div>
        <div style={{ display: 'flex', gap: '0.3rem' }}>
          <button type="button" className="btn btn-sm" onClick={startNewChat} title="New chat">
            <Plus size={14} />
          </button>
          <button type="button" className="btn btn-sm" onClick={onClose} aria-label="Close AI Assistant">
            <X size={14} />
          </button>
        </div>
      </div>

      {profile?.role === 'teacher' && (
        <div className="tabs" style={{ padding: '0.5rem 0.9rem' }}>
          <button
            type="button"
            className={`tab-btn ${mode === 'chat' ? 'active' : ''}`}
            onClick={() => setMode('chat')}
          >
            Assistant
          </button>
          <button
            type="button"
            className={`tab-btn ${mode === 'research' ? 'active' : ''}`}
            onClick={() => setMode('research')}
          >
            <BookOpen size={13} style={{ marginRight: 4, verticalAlign: 'middle' }} />
            Research
          </button>
        </div>
      )}

      {conversations.length > 0 && (
        <div style={{ padding: '0.4rem 0.9rem', borderBottom: '1px solid var(--border)' }}>
          <select
            className="select"
            aria-label="Conversation history"
            value={activeConvId || ''}
            onChange={(e) => setActiveConvId(e.target.value || null)}
          >
            <option value="">New conversation</option>
            {conversations.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="ai-messages">
        {messages.length === 0 && (
          <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
            {profile?.role === 'teacher'
              ? 'Ask for lesson ideas, differentiation scaffolds, or switch to Research mode for topic summaries. Student PII is never sent to AI providers.'
              : 'Ask for step-by-step explanations or study tips. Answer keys for active quizzes are never shared.'}
          </div>
        )}

        {messages.map((m) => (
          <div key={m.id} className={`ai-bubble ${m.sender_role}`}>
            <div>{m.content}</div>
            {m.sources && m.sources.length > 0 && (
              <div style={{ marginTop: '0.5rem', paddingTop: '0.4rem', borderTop: '1px solid var(--border)' }}>
                <strong style={{ fontSize: '0.78rem' }}>Sources:</strong>
                <ul style={{ margin: '0.25rem 0 0', paddingLeft: '1.1rem', fontSize: '0.78rem' }}>
                  {m.sources.map((s, idx) => (
                    <li key={idx}>
                      <a href={s.url} target="_blank" rel="noreferrer">
                        {s.title}
                      </a>
                      {s.publisher ? ` (${s.publisher})` : ''}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        ))}

        {error && <div className="banner banner-error">{error}</div>}
      </div>

      <form
        onSubmit={handleSend}
        style={{
          padding: '0.75rem',
          borderTop: '1px solid var(--border)',
          display: 'flex',
          gap: '0.45rem',
        }}
      >
        <input
          className="input"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={mode === 'research' ? 'Ask a curriculum research question...' : 'Ask Edumate AI...'}
          disabled={sending}
        />
        <button type="submit" className="btn btn-primary" disabled={sending || !input.trim()}>
          <Send size={15} />
        </button>
      </form>
    </aside>
  );
};
