import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, Plus } from 'lucide-react';
import { useAuth } from '../../app/AuthContext';
import { supabase } from '../../lib/supabase';
import { DEMO_IDS } from '../../lib/demoStore';
import { StatusBadge } from '../../components/StatusBadge';

interface EnrolledClass {
  id: string;
  name: string;
  subject: string;
  education_level: string;
}

interface UpcomingQuiz {
  assignmentId: string;
  title: string;
  due_at: string | null;
  difficulty: string;
}

export const StudentDashboardPage: React.FC = () => {
  const { profile, isDemoMode } = useAuth();
  const [classes, setClasses] = useState<EnrolledClass[]>([]);
  const [quizzes, setQuizzes] = useState<UpcomingQuiz[]>([]);

  useEffect(() => {
    const load = async () => {
      if (isDemoMode) {
        setClasses([
          { id: DEMO_IDS.classId, name: 'Biology 10A', subject: 'Biology', education_level: 'Secondary' },
        ]);
        setQuizzes([
          {
            assignmentId: DEMO_IDS.assignmentId,
            title: 'Photosynthesis Check',
            due_at: new Date(Date.now() + 4 * 86400000).toISOString(),
            difficulty: 'intermediate',
          },
        ]);
        return;
      }

      if (!supabase || !profile) return;
      const [clsRes, qaRes] = await Promise.all([
        supabase
          .from('class_members')
          .select('classes(id, name, subject, education_level)')
          .eq('student_id', profile.id)
          .eq('status', 'active'),
        supabase
          .from('quiz_assignments')
          .select('id, quizzes(title, due_at, difficulty, status)')
          .eq('is_open', true),
      ]);

      if (clsRes.data) {
        setClasses(
          clsRes.data
            .map((r) => r.classes as unknown as EnrolledClass | null)
            .filter((c): c is EnrolledClass => Boolean(c))
        );
      }

      if (qaRes.data) {
        setQuizzes(
          qaRes.data
            .map((r) => {
              const q = r.quizzes as unknown as {
                title: string;
                due_at: string | null;
                difficulty: string;
                status: string;
              } | null;
              if (!q || q.status !== 'published') return null;
              return {
                assignmentId: r.id,
                title: q.title,
                due_at: q.due_at,
                difficulty: q.difficulty,
              };
            })
            .filter((x): x is UpcomingQuiz => Boolean(x))
        );
      }
    };
    void load();
  }, [profile?.id, isDemoMode]);

  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '1.45rem' }}>Student Dashboard</h1>
          <p style={{ margin: '0.2rem 0 0', color: 'var(--text-muted)', fontSize: '0.9rem' }}>
            View your enrolled classes, teacher-published materials, and assigned quizzes.
          </p>
        </div>
        <Link to="/student/join" className="btn btn-primary">
          <Plus size={15} /> Join a Class
        </Link>
      </div>

      <div className="grid grid-2">
        <div className="card">
          <h2 style={{ marginTop: 0, fontSize: '1.05rem' }}>Enrolled Classes</h2>
          {classes.length === 0 ? (
            <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>
              You haven&apos;t joined any classes yet. Ask your teacher for a class join code.
            </p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
              {classes.map((c) => (
                <Link
                  key={c.id}
                  to={`/student/classes/${c.id}`}
                  style={{
                    padding: '0.7rem',
                    border: '1px solid var(--border)',
                    borderRadius: 8,
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    color: 'inherit',
                  }}
                >
                  <div>
                    <strong>{c.name}</strong>
                    <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                      {c.subject} • {c.education_level}
                    </div>
                  </div>
                  <BookOpen size={17} color="#2563eb" />
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className="card">
          <h2 style={{ marginTop: 0, fontSize: '1.05rem' }}>Assigned Quizzes</h2>
          {quizzes.length === 0 ? (
            <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>No open quizzes assigned right now.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
              {quizzes.map((q) => (
                <div
                  key={q.assignmentId}
                  style={{
                    padding: '0.7rem',
                    border: '1px solid var(--border)',
                    borderRadius: 8,
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '0.5rem',
                  }}
                >
                  <div>
                    <strong>{q.title}</strong>
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                      Difficulty: {q.difficulty}
                      {q.due_at ? ` • Due ${new Date(q.due_at).toLocaleDateString()}` : ''}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
                    <StatusBadge status="published" />
                    <Link to={`/student/quizzes/${q.assignmentId}`} className="btn btn-sm btn-primary">
                      Open Quiz
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </>
  );
};
