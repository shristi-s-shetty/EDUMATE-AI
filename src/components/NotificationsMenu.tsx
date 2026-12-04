import React, { useEffect, useState } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import { useAuth } from '../app/AuthContext';
import { supabase } from '../lib/supabase';

interface NotificationItem {
  id: string;
  title: string | null;
  message: string | null;
  related_type: string;
  scheduled_for: string;
  read_at: string | null;
}

const DEMO_NOTIFICATIONS: NotificationItem[] = [
  {
    id: 'demo-n1',
    title: 'Quiz due in 48 hours',
    message: 'Photosynthesis Check is due soon (Sample reminder).',
    related_type: 'quiz',
    scheduled_for: new Date().toISOString(),
    read_at: null,
  },
];

export const NotificationsMenu: React.FC = () => {
  const { profile, isDemoMode } = useAuth();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationItem[]>([]);

  const load = async () => {
    if (isDemoMode) {
      setItems(DEMO_NOTIFICATIONS);
      return;
    }
    if (!supabase || !profile) return;
    const { data } = await supabase
      .from('notifications')
      .select('id, title, message, related_type, scheduled_for, read_at')
      .eq('user_id', profile.id)
      .order('scheduled_for', { ascending: false })
      .limit(15);
    if (data) setItems(data);
  };

  useEffect(() => {
    void load();
  }, [profile?.id, isDemoMode]);

  const unreadCount = items.filter((i) => !i.read_at).length;

  const markRead = async (id: string) => {
    if (isDemoMode) {
      setItems((prev) => prev.map((i) => (i.id === id ? { ...i, read_at: new Date().toISOString() } : i)));
      return;
    }
    if (!supabase) return;
    await supabase.rpc('mark_notification_read', { p_notification_id: id });
    await load();
  };

  const markAllRead = async () => {
    if (isDemoMode) {
      setItems((prev) => prev.map((i) => ({ ...i, read_at: i.read_at || new Date().toISOString() })));
      return;
    }
    if (!supabase) return;
    await supabase.rpc('mark_all_notifications_read');
    await load();
  };

  return (
    <div style={{ position: 'relative' }}>
      <button
        type="button"
        className="btn btn-sm"
        onClick={() => setOpen((o) => !o)}
        aria-label="Notifications"
      >
        <Bell size={16} />
        {unreadCount > 0 && (
          <span className="badge badge-danger" style={{ padding: '0 0.4rem' }}>
            {unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          className="card"
          style={{
            position: 'absolute',
            right: 0,
            top: '115%',
            width: 320,
            maxHeight: 380,
            overflowY: 'auto',
            zIndex: 50,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.6rem' }}>
            <strong style={{ fontSize: '0.9rem' }}>Notifications</strong>
            {unreadCount > 0 && (
              <button type="button" className="btn btn-sm" onClick={markAllRead}>
                <CheckCheck size={14} /> Mark all read
              </button>
            )}
          </div>

          {items.length === 0 ? (
            <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--text-muted)' }}>
              No notifications yet.
            </p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              {items.map((n) => (
                <div
                  key={n.id}
                  style={{
                    padding: '0.5rem',
                    borderRadius: 6,
                    background: n.read_at ? 'transparent' : 'var(--primary-soft)',
                    border: '1px solid var(--border)',
                    fontSize: '0.82rem',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem' }}>
                    <strong>{n.title || n.related_type}</strong>
                    {!n.read_at && (
                      <button type="button" className="btn btn-sm" onClick={() => markRead(n.id)}>
                        Read
                      </button>
                    )}
                  </div>
                  {n.message && <p style={{ margin: '0.25rem 0 0', color: 'var(--text-muted)' }}>{n.message}</p>}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
