import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BookOpen } from 'lucide-react';
import { useAuth } from '../../app/AuthContext';
import { supabase } from '../../lib/supabase';
import { DEMO_IDS } from '../../lib/demoStore';

interface ClassPreview {
  id: string;
  name: string;
  subject: string;
  education_level: string;
  description: string | null;
  teacher_display_name: string;
}

export const JoinClassPage: React.FC = () => {
  const { isDemoMode } = useAuth();
  const navigate = useNavigate();
  const [code, setCode] = useState('');
  const [preview, setPreview] = useState<ClassPreview | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setPreview(null);
    const normalized = code.trim().toUpperCase();
    if (!normalized) return;

    setBusy(true);
    try {
      if (isDemoMode) {
        if (normalized === 'BIO10A7K') {
          setPreview({
            id: DEMO_IDS.classId,
            name: 'Biology 10A',
            subject: 'Biology',
            education_level: 'Secondary',
            description: 'Core secondary biology class.',
            teacher_display_name: 'Demo Teacher (Sample)',
          });
        } else {
          throw new Error('Class code not found. Try BIO10A7K in Demo Mode.');
        }
        return;
      }

      if (!supabase) throw new Error('Supabase is not configured.');
      const { data, error: rpcErr } = await supabase.rpc('preview_class_by_code', {
        p_join_code: normalized,
      });
      if (rpcErr) throw rpcErr;
      if (!data || data.length === 0) {
        throw new Error('Class code was not found or is no longer active.');
      }
      setPreview(data[0]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to look up code.');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmJoin = async () => {
    if (!preview) return;
    setBusy(true);
    setError(null);
    try {
      if (isDemoMode) {
        navigate(`/student/classes/${preview.id}`);
        return;
      }
      if (!supabase) throw new Error('Supabase is not configured.');
      const { data: joinedClassId, error: joinErr } = await supabase.rpc('join_class_by_code', {
        p_join_code: code.trim().toUpperCase(),
      });
      if (joinErr) throw joinErr;
      navigate(`/student/classes/${joinedClassId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not join class.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card" style={{ maxWidth: 520 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem' }}>
        <BookOpen size={20} color="#2563eb" />
        <h1 style={{ margin: 0, fontSize: '1.35rem' }}>Join a Class</h1>
      </div>
      <p style={{ margin: '0 0 1rem', color: 'var(--text-muted)', fontSize: '0.88rem' }}>
        Enter the joining code provided by your teacher. You can preview class details before confirming enrollment.
      </p>

      {error && <div className="banner banner-error" style={{ marginBottom: '0.9rem' }}>{error}</div>}

      <form onSubmit={handleLookup} style={{ display: 'flex', gap: '0.5rem', marginBottom: '1rem' }}>
        <input
          className="input"
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          placeholder="e.g. BIO10A7K"
          required
        />
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy ? 'Checking...' : 'Find Class'}
        </button>
      </form>

      {preview && (
        <div style={{ padding: '0.9rem', border: '1px solid var(--border)', borderRadius: 8, background: 'var(--surface-alt)' }}>
          <h3 style={{ margin: '0 0 0.25rem' }}>{preview.name}</h3>
          <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: '0.5rem' }}>
            {preview.subject} • {preview.education_level} • Teacher: {preview.teacher_display_name}
          </div>
          {preview.description && <p style={{ margin: '0 0 0.75rem', fontSize: '0.86rem' }}>{preview.description}</p>}
          <button type="button" className="btn btn-success" onClick={handleConfirmJoin} disabled={busy}>
            Confirm &amp; Join Class
          </button>
        </div>
      )}
    </div>
  );
};
