import React, { useEffect, useState } from 'react';
import { BarChart3, FileDown } from 'lucide-react';
import { useAuth } from '../../app/AuthContext';
import { supabase } from '../../lib/supabase';
import { exportPerformanceReportPdf } from '../../lib/pdfExport';
import { StatusBadge } from '../../components/StatusBadge';

interface PerfRow {
  quiz_id: string;
  title: string;
  difficulty: string;
  status: string;
  total_attempts: number;
  submitted_count: number;
  avg_score: number | null;
  min_score: number | null;
  max_score: number | null;
}

interface AttemptRow {
  id: string;
  studentName: string;
  quizTitle: string;
  status: string;
  score: number | null;
  max_score: number | null;
  submitted_at: string | null;
  visibility_warning_count: number;
}

export const TeacherResultsPage: React.FC = () => {
  const { profile, isDemoMode } = useAuth();
  const [summaries, setSummaries] = useState<PerfRow[]>([]);
  const [attempts, setAttempts] = useState<AttemptRow[]>([]);

  useEffect(() => {
    const load = async () => {
      if (isDemoMode) {
        setSummaries([
          {
            quiz_id: 'q1',
            title: 'Photosynthesis Check',
            difficulty: 'intermediate',
            status: 'published',
            total_attempts: 1,
            submitted_count: 1,
            avg_score: 9,
            min_score: 9,
            max_score: 9,
          },
        ]);
        setAttempts([
          {
            id: 'a1',
            studentName: 'Amina Patel (Sample)',
            quizTitle: 'Photosynthesis Check',
            status: 'graded',
            score: 9,
            max_score: 10,
            submitted_at: new Date().toISOString(),
            visibility_warning_count: 0,
          },
        ]);
        return;
      }

      if (!supabase || !profile) return;
      const [sumRes, attRes] = await Promise.all([
        supabase.from('teacher_quiz_performance').select('*').eq('teacher_id', profile.id),
        supabase
          .from('quiz_attempts')
          .select('id, status, score, max_score, submitted_at, visibility_warning_count, profiles(display_name), quiz_assignments(quizzes(title))')
          .order('started_at', { ascending: false })
          .limit(50),
      ]);

      if (sumRes.data) setSummaries(sumRes.data as PerfRow[]);
      if (attRes.data) {
        setAttempts(
          attRes.data.map((r) => {
            const prof = r.profiles as unknown as { display_name?: string } | null;
            const qa = r.quiz_assignments as unknown as { quizzes?: { title?: string } } | null;
            return {
              id: r.id,
              studentName: prof?.display_name || 'Student',
              quizTitle: qa?.quizzes?.title || 'Quiz',
              status: r.status,
              score: r.score,
              max_score: r.max_score,
              submitted_at: r.submitted_at,
              visibility_warning_count: r.visibility_warning_count,
            };
          })
        );
      }
    };
    void load();
  }, [profile?.id, isDemoMode]);

  const handleExport = () => {
    exportPerformanceReportPdf({
      className: 'Edumate Class Summary',
      quizTitle: summaries[0]?.title || 'Quiz Results',
      rows: attempts.map((a) => ({
        studentName: a.studentName,
        status: a.status,
        score: a.score !== null ? `${a.score}/${a.max_score ?? 10}` : 'Pending',
        submittedAt: a.submitted_at ? new Date(a.submitted_at).toLocaleString() : 'In progress',
        warnings: a.visibility_warning_count,
      })),
    });
  };

  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <BarChart3 size={20} color="#2563eb" />
          <h1 style={{ margin: 0, fontSize: '1.35rem' }}>Results &amp; Descriptive Analytics</h1>
        </div>
        <button type="button" className="btn btn-sm" onClick={handleExport}>
          <FileDown size={14} /> Export Report PDF
        </button>
      </div>

      <div className="banner banner-info">
        Analytics are descriptive summaries of submitted objective scores. Tab-visibility counts are limited signals, not proof of cheating.
      </div>

      <div className="grid grid-3">
        {summaries.map((s) => (
          <div key={s.quiz_id} className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.35rem' }}>
              <strong>{s.title}</strong>
              <StatusBadge status={s.status} />
            </div>
            <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
              Difficulty: {s.difficulty} • Submissions: {s.submitted_count}/{s.total_attempts}
            </div>
            <div style={{ marginTop: '0.5rem', fontWeight: 600 }}>
              Avg: {s.avg_score ?? '—'} | Min: {s.min_score ?? '—'} | Max: {s.max_score ?? '—'}
            </div>
          </div>
        ))}
      </div>

      <div className="card table-wrap">
        <h2 style={{ marginTop: 0, fontSize: '1.05rem' }}>Student Submissions</h2>
        <table>
          <thead>
            <tr>
              <th>Student</th>
              <th>Quiz</th>
              <th>Status</th>
              <th>Score</th>
              <th>Submitted</th>
              <th>Visibility Warnings</th>
            </tr>
          </thead>
          <tbody>
            {attempts.length === 0 ? (
              <tr><td colSpan={6}>No quiz attempts recorded yet.</td></tr>
            ) : (
              attempts.map((a) => (
                <tr key={a.id}>
                  <td>{a.studentName}</td>
                  <td>{a.quizTitle}</td>
                  <td><StatusBadge status={a.status} /></td>
                  <td>{a.score !== null ? `${a.score} / ${a.max_score ?? 10}` : '—'}</td>
                  <td>{a.submitted_at ? new Date(a.submitted_at).toLocaleString() : 'In progress'}</td>
                  <td>{a.visibility_warning_count}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </>
  );
};
