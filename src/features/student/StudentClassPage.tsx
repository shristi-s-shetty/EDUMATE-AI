import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Download } from 'lucide-react';
import { useAuth } from '../../app/AuthContext';
import { supabase } from '../../lib/supabase';
import { StatusBadge } from '../../components/StatusBadge';
import type { DifferentiationTier } from '../../types/database';

interface PublishedPack {
  id: string;
  topic: string;
  subject: string;
  published_at: string | null;
  differentiated_activities: {
    tier: DifferentiationTier;
    content: { instructions?: string; task?: string };
  }[];
}

interface PublishedMaterial {
  id: string;
  title: string;
  material_type: string;
  tier: string;
  storage_bucket: string | null;
  storage_path: string | null;
  published_at: string | null;
}

interface PublishedQuiz {
  assignmentId: string;
  title: string;
  difficulty: string;
  due_at: string | null;
}

export const StudentClassPage: React.FC = () => {
  const { classId } = useParams<{ classId: string }>();
  const { profile, isDemoMode } = useAuth();

  const [className, setClassName] = useState('Class');
  const [teacherName, setTeacherName] = useState('Teacher');
  const [packs, setPacks] = useState<PublishedPack[]>([]);
  const [materials, setMaterials] = useState<PublishedMaterial[]>([]);
  const [announcements, setAnnouncements] = useState<{ id: string; title: string; body: string }[]>([]);
  const [quizzes, setQuizzes] = useState<PublishedQuiz[]>([]);
  const [attendance, setAttendance] = useState<{ attendance_date: string; status: string }[]>([]);
  const [selectedTier, setSelectedTier] = useState<DifferentiationTier>('core');
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    const load = async () => {
      if (!classId) return;
      if (isDemoMode) {
        setClassName('Biology 10A');
        setTeacherName('Demo Teacher (Sample)');
        setAnnouncements([
          { id: 'a1', title: 'Quiz Opens This Week', body: 'Review Support/Core/Challenge activities before Friday.' },
        ]);
        setPacks([
          {
            id: 'demo-pack',
            topic: 'Photosynthesis',
            subject: 'Biology',
            published_at: new Date().toISOString(),
            differentiated_activities: [
              { tier: 'support', content: { instructions: 'Use a labelled diagram & word bank.', task: 'Label inputs and outputs.' } },
              { tier: 'core', content: { instructions: 'Complete the standard explanation.', task: 'Explain the role of light.' } },
              { tier: 'challenge', content: { instructions: 'Apply to a new scenario.', task: 'Predict low-light effects and justify.' } },
            ],
          },
        ]);
        setQuizzes([
          { assignmentId: '66666666-6666-4666-8666-666666666661', title: 'Photosynthesis Check', difficulty: 'intermediate', due_at: new Date(Date.now() + 4 * 86400000).toISOString() },
        ]);
        return;
      }

      if (!supabase || !profile) return;
      const [clsRes, packRes, matRes, annRes, qaRes, attRes] = await Promise.all([
        supabase.from('classes').select('name, profiles(display_name)').eq('id', classId).single(),
        supabase
          .from('lesson_packs')
          .select('id, topic, subject, published_at, differentiated_activities(tier, content)')
          .eq('class_id', classId)
          .eq('status', 'published')
          .order('published_at', { ascending: false }),
        supabase
          .from('materials')
          .select('id, title, material_type, tier, storage_bucket, storage_path, published_at')
          .eq('class_id', classId)
          .eq('status', 'published')
          .order('published_at', { ascending: false }),
        supabase
          .from('announcements')
          .select('id, title, body')
          .eq('class_id', classId)
          .eq('status', 'published')
          .order('is_pinned', { ascending: false }),
        supabase
          .from('quiz_assignments')
          .select('id, quizzes(title, difficulty, due_at, status)')
          .eq('class_id', classId)
          .eq('is_open', true),
        supabase
          .from('attendance_records')
          .select('attendance_date, status')
          .eq('class_id', classId)
          .eq('student_id', profile.id)
          .order('attendance_date', { ascending: false })
          .limit(10),
      ]);

      if (clsRes.data) {
        const prof = clsRes.data.profiles as unknown as { display_name?: string } | null;
        setClassName(clsRes.data.name);
        setTeacherName(prof?.display_name || 'Teacher');
      }
      if (packRes.data) setPacks(packRes.data as unknown as PublishedPack[]);
      if (matRes.data) setMaterials(matRes.data);
      if (annRes.data) setAnnouncements(annRes.data);
      if (qaRes.data) {
        setQuizzes(
          qaRes.data
            .map((r) => {
              const q = r.quizzes as unknown as { title: string; difficulty: string; due_at: string | null; status: string } | null;
              if (!q || q.status !== 'published') return null;
              return { assignmentId: r.id, title: q.title, difficulty: q.difficulty, due_at: q.due_at };
            })
            .filter((x): x is PublishedQuiz => Boolean(x))
        );
      }
      if (attRes.data) setAttendance(attRes.data);
    };
    void load();
  }, [classId, profile?.id, isDemoMode]);

  const downloadFile = async (bucket: string, path: string) => {
    if (!supabase) return;
    const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path, 120);
    if (error || !data?.signedUrl) {
      setNotice(error?.message || 'Unable to generate download link.');
      return;
    }
    window.open(data.signedUrl, '_blank', 'noopener,noreferrer');
  };

  return (
    <>
      <div className="card">
        <h1 style={{ margin: 0, fontSize: '1.35rem' }}>{className}</h1>
        <div style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>Teacher: {teacherName}</div>
      </div>

      {notice && <div className="banner banner-error">{notice}</div>}

      {announcements.length > 0 && (
        <div className="card">
          <h2 style={{ marginTop: 0, fontSize: '1.05rem' }}>Class Announcements</h2>
          {announcements.map((a) => (
            <div key={a.id} style={{ padding: '0.6rem', border: '1px solid var(--border)', borderRadius: 8, marginBottom: '0.45rem' }}>
              <strong>{a.title}</strong>
              <p style={{ margin: '0.25rem 0 0', fontSize: '0.86rem', color: 'var(--text-muted)' }}>{a.body}</p>
            </div>
          ))}
        </div>
      )}

      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.85rem' }}>
          <h2 style={{ margin: 0, fontSize: '1.05rem' }}>Published Lesson Packs &amp; Activities</h2>
          <div className="tabs" style={{ borderBottom: 'none', paddingBottom: 0 }}>
            {(['support', 'core', 'challenge'] as DifferentiationTier[]).map((t) => (
              <button
                key={t}
                type="button"
                className={`tab-btn ${selectedTier === t ? 'active' : ''}`}
                onClick={() => setSelectedTier(t)}
                style={{ textTransform: 'capitalize' }}
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        {packs.length === 0 ? (
          <p style={{ color: 'var(--text-muted)' }}>No published lesson packs yet.</p>
        ) : (
          packs.map((p) => {
            const act = p.differentiated_activities?.find((a) => a.tier === selectedTier);
            return (
              <div key={p.id} style={{ padding: '0.75rem', border: '1px solid var(--border)', borderRadius: 8, marginBottom: '0.6rem' }}>
                <strong>{p.subject}: {p.topic}</strong>
                {act ? (
                  <div style={{ marginTop: '0.4rem', fontSize: '0.86rem' }}>
                    <div><strong>Instructions ({selectedTier}):</strong> {act.content.instructions}</div>
                    <div><strong>Task:</strong> {act.content.task}</div>
                  </div>
                ) : (
                  <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>No {selectedTier} activity attached.</div>
                )}
              </div>
            );
          })
        )}
      </div>

      <div className="grid grid-2">
        <div className="card">
          <h2 style={{ marginTop: 0, fontSize: '1.05rem' }}>Published Worksheets &amp; Files</h2>
          {materials.length === 0 ? (
            <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>No uploaded files published yet.</p>
          ) : (
            materials.map((m) => (
              <div key={m.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.5rem 0', borderBottom: '1px solid var(--border)' }}>
                <div>
                  <strong>{m.title}</strong>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{m.material_type} • {m.tier}</div>
                </div>
                {m.storage_bucket && m.storage_path && (
                  <button type="button" className="btn btn-sm" onClick={() => downloadFile(m.storage_bucket!, m.storage_path!)}>
                    <Download size={14} /> Open
                  </button>
                )}
              </div>
            ))
          )}
        </div>

        <div className="card">
          <h2 style={{ marginTop: 0, fontSize: '1.05rem' }}>Quizzes &amp; My Attendance</h2>
          {quizzes.map((q) => (
            <div key={q.assignmentId} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.6rem' }}>
              <div>
                <strong>{q.title}</strong>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{q.difficulty}</div>
              </div>
              <Link to={`/student/quizzes/${q.assignmentId}`} className="btn btn-sm btn-primary">Start / View</Link>
            </div>
          ))}
          {attendance.length > 0 && (
            <div style={{ marginTop: '0.8rem' }}>
              <strong style={{ fontSize: '0.86rem' }}>Recent Attendance</strong>
              {attendance.map((a, idx) => (
                <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem', padding: '0.25rem 0' }}>
                  <span>{a.attendance_date}</span>
                  <StatusBadge status={a.status} />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </>
  );
};
