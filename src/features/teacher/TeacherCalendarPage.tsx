import React, { useEffect, useState } from 'react';
import { useAuth } from '../../app/AuthContext';
import { supabase } from '../../lib/supabase';

interface DeadlineItem {
  id: string;
  kind: 'Quiz' | 'Assignment' | 'Continuation';
  title: string;
  dueDate: string;
  status: string;
}

export const TeacherCalendarPage: React.FC = () => {
  const { profile, isDemoMode } = useAuth();
  const [items, setItems] = useState<DeadlineItem[]>([]);

  useEffect(() => {
    const load = async () => {
      if (isDemoMode) {
        setItems([
          {
            id: 'd1',
            kind: 'Quiz',
            title: 'Photosynthesis Check (72h & 48h reminders planned)',
            dueDate: new Date(Date.now() + 4 * 86400000).toISOString(),
            status: 'published',
          },
          {
            id: 'd2',
            kind: 'Continuation',
            title: 'Photosynthesis — Next-Day Unfinished Practice',
            dueDate: new Date(Date.now() + 86400000).toISOString(),
            status: 'draft',
          },
        ]);
        return;
      }

      if (!supabase || !profile) return;
      const [qRes, aRes, cRes] = await Promise.all([
        supabase.from('quizzes').select('id, title, due_at, status').eq('teacher_id', profile.id).not('due_at', 'is', null),
        supabase.from('assignments').select('id, title, due_at, status').eq('teacher_id', profile.id),
        supabase.from('continuation_plans').select('id, next_session_date, status').eq('teacher_id', profile.id),
      ]);

      const combined: DeadlineItem[] = [
        ...(qRes.data || []).map((q) => ({
          id: q.id,
          kind: 'Quiz' as const,
          title: q.title,
          dueDate: q.due_at || '',
          status: q.status,
        })),
        ...(aRes.data || []).map((a) => ({
          id: a.id,
          kind: 'Assignment' as const,
          title: a.title,
          dueDate: a.due_at,
          status: a.status,
        })),
        ...(cRes.data || []).map((c) => ({
          id: c.id,
          kind: 'Continuation' as const,
          title: 'Scheduled Lesson Continuation',
          dueDate: c.next_session_date,
          status: c.status,
        })),
      ].sort((x, y) => new Date(x.dueDate).getTime() - new Date(y.dueDate).getTime());

      setItems(combined);
    };
    void load();
  }, [profile?.id, isDemoMode]);

  return (
    <>
      <div className="flex flex-col gap-gutter-xs">
        <h1 className="font-headline text-headline-lg text-light-on-surface">Calendar &amp; Deadlines</h1>
        <p className="font-body text-body-md text-light-on-surface-variant">
          Upcoming quiz deadlines, assignments, and next-day lesson continuation schedules. In-app reminders trigger 72h and 48h prior via the scheduled Edge Function.
        </p>
      </div>

      <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg shadow-sm flex flex-col gap-gutter-sm">
        {items.length === 0 ? (
          <p className="font-body text-body-md text-light-on-surface-variant">No scheduled deadlines yet.</p>
        ) : (
          items.map((item) => {
            const overdue = new Date(item.dueDate).getTime() < Date.now();
            return (
              <div
                key={item.id}
                className="p-gutter-md rounded border border-light-outline-variant flex items-center justify-between gap-gutter-md"
              >
                <div>
                  <span className="font-label text-label-sm text-light-primary">{item.kind}</span>
                  <div className="font-title text-title-md">{item.title}</div>
                  <div className="font-mono text-body-sm text-light-on-surface-variant">
                    {new Date(item.dueDate).toLocaleString()}
                  </div>
                </div>
                <span
                  className={`px-gutter-sm py-gutter-xs rounded-full font-label text-label-sm ${
                    overdue ? 'bg-light-error-container text-light-on-error-container' : 'bg-success-container text-on-success-container'
                  }`}
                >
                  {overdue ? 'Past Due' : item.status}
                </span>
              </div>
            );
          })
        )}
      </div>
    </>
  );
};
