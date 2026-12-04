import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { useAuth } from '../../app/AuthContext';
import { supabase } from '../../lib/supabase';
import { DEMO_IDS, generateJoinCode } from '../../lib/demoStore';

interface TeacherClass {
  id: string;
  name: string;
  subject: string;
  education_level: string;
  description: string | null;
  join_code: string;
  is_active: boolean;
}

export const TeacherClassesPage: React.FC = () => {
  const { profile, isDemoMode } = useAuth();
  const [classes, setClasses] = useState<TeacherClass[]>([]);
  const [name, setName] = useState('');
  const [subject, setSubject] = useState('');
  const [educationLevel, setEducationLevel] = useState('Secondary');
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    if (isDemoMode) {
      setClasses([
        {
          id: DEMO_IDS.classId,
          name: 'Biology 10A',
          subject: 'Biology',
          education_level: 'Secondary',
          description: 'Core secondary biology class.',
          join_code: 'BIO10A7K',
          is_active: true,
        },
      ]);
      return;
    }
    if (!supabase || !profile) return;
    const { data } = await supabase
      .from('classes')
      .select('id, name, subject, education_level, description, join_code, is_active')
      .eq('teacher_id', profile.id)
      .order('created_at', { ascending: false });
    if (data) setClasses(data);
  };

  useEffect(() => {
    void load();
  }, [profile?.id, isDemoMode]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    const joinCode = generateJoinCode(8);
    try {
      if (isDemoMode) {
        setClasses((prev) => [
          {
            id: `demo-${Date.now()}`,
            name: name.trim(),
            subject: subject.trim(),
            education_level: educationLevel,
            description: description.trim() || null,
            join_code: joinCode,
            is_active: true,
          },
          ...prev,
        ]);
      } else if (supabase && profile) {
        const { error: insErr } = await supabase.from('classes').insert({
          teacher_id: profile.id,
          name: name.trim(),
          subject: subject.trim(),
          education_level: educationLevel,
          description: description.trim() || null,
          join_code: joinCode,
        });
        if (insErr) throw insErr;
        await load();
      }
      setName('');
      setSubject('');
      setDescription('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create class.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <h1 style={{ margin: 0, fontSize: '1.4rem' }}>Classes &amp; Joining Codes</h1>

      <div className="grid grid-2">
        <div className="card">
          <h2 style={{ marginTop: 0, fontSize: '1.05rem' }}>Create New Class</h2>
          {error && <div className="banner banner-error" style={{ marginBottom: '0.75rem' }}>{error}</div>}
          <form onSubmit={handleCreate}>
            <div className="form-group">
              <label className="form-label" htmlFor="cls-name">Class Name</label>
              <input
                id="cls-name"
                className="input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Biology 10A"
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="cls-subject">Subject</label>
              <input
                id="cls-subject"
                className="input"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="e.g. Biology"
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="cls-level">Education Level</label>
              <select
                id="cls-level"
                className="select"
                value={educationLevel}
                onChange={(e) => setEducationLevel(e.target.value)}
              >
                <option value="School">School</option>
                <option value="Secondary">Secondary</option>
                <option value="Higher Secondary">Higher Secondary</option>
                <option value="College">College</option>
                <option value="Other">Other</option>
              </select>
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="cls-desc">Description (optional)</label>
              <textarea
                id="cls-desc"
                className="textarea"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>
            <button type="submit" className="btn btn-primary" disabled={busy}>
              <Plus size={15} /> {busy ? 'Creating...' : 'Create Class & Generate Code'}
            </button>
          </form>
        </div>

        <div className="card">
          <h2 style={{ marginTop: 0, fontSize: '1.05rem' }}>Active Classes</h2>
          {classes.length === 0 ? (
            <p style={{ color: 'var(--text-muted)' }}>No classes created yet.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
              {classes.map((c) => (
                <div
                  key={c.id}
                  style={{
                    padding: '0.75rem',
                    border: '1px solid var(--border)',
                    borderRadius: 8,
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '0.5rem',
                  }}
                >
                  <div>
                    <strong>{c.name}</strong>
                    <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                      {c.subject} • {c.education_level} • Code: <code>{c.join_code}</code>
                    </div>
                  </div>
                  <Link to={`/teacher/classes/${c.id}`} className="btn btn-sm btn-primary">
                    Open Class
                  </Link>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </>
  );
};
