import React, { useEffect, useState } from 'react';
import { useAuth } from '../../app/AuthContext';
import { supabase } from '../../lib/supabase';

interface NotifRow {
  id: string;
  title: string | null;
  message: string | null;
  related_type: string;
  reminder_offset_hours: number | null;
  scheduled_for: string;
  read_at: string | null;
}

export const StudentNotificationsPage: React.FC = () => {
  const { profile, isDemoMode } = useAuth();
  const [items, setItems] = useState<NotifRow[]>([]);

  const load = async () => {
    if (isDemoMode) {
      setItems([
        {
          id: 'n1',
          title: 'Quiz due in 48 hours',
          message: 'Photosynthesis Check is due soon (Sample 48h reminder).',
          related_type: 'quiz',
          reminder_offset_hours: 48,
          scheduled_for: new Date().toISOString(),
          read_at: null,
        },
      ]);
      return;
    }
    if (!supabase || !profile) return;
    const { data } = await supabase
      .from('notifications')
      .select('id, title, message, related_type, reminder_offset_hours, scheduled_for, read_at')
      .eq('user_id', profile.id)
      .order('scheduled_for', { ascending: false });
    if (data) setItems(data);
  };

  useEffect(() => {
    void load();
  }, [profile?.id, isDemoMode]);

  const markAll = async () => {
    if (isDemoMode) {
      setItems((prev) => prev.map((i) => ({ ...i, read_at: new Date().toISOString() })));
      return;
    }
    if (!supabase) return;
    await supabase.rpc('mark_all_notifications_read');
    await load();
  };

  return (
    <>
      <div className="flex items-center justify-between gap-gutter-md">
        <div>
          <h1 className="font-headline text-headline-lg">Notifications &amp; Deadline Reminders</h1>
          <p className="font-body text-body-md text-light-on-surface-variant">
            In-app reminders scheduled 72 hours and 48 hours before quiz and assignment deadlines.
          </p>
        </div>
        <button
          type="button"
          onClick={markAll}
          className="px-gutter-md py-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest font-label text-label-md"
        >
          Mark All Read
        </button>
      </div>

      <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg shadow-sm flex flex-col gap-gutter-sm">
        {items.length === 0 ? (
          <p className="text-body-md text-light-on-surface-variant">No notifications yet.</p>
        ) : (
          items.map((n) => (
            <div
              key={n.id}
              className={`p-gutter-md rounded border border-light-outline-variant flex items-center justify-between gap-gutter-md ${
                n.read_at ? 'bg-light-surface-container-lowest' : 'bg-blue-tint/60'
              }`}
            >
              <div>
                <strong className="font-title text-title-md">{n.title || n.related_type}</strong>
                {n.message && <p className="text-body-sm text-light-on-surface-variant">{n.message}</p>}
              </div>
              <span className="font-mono text-label-sm text-light-on-surface-variant">
                {new Date(n.scheduled_for).toLocaleDateString()}
              </span>
            </div>
          ))
        )}
      </div>
    </>
  );
};
