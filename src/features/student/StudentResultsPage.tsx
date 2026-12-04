import React, { useEffect, useState } from 'react';
import { useAuth } from '../../app/AuthContext';
import { supabase } from '../../lib/supabase';
import { StatusBadge } from '../../components/StatusBadge';

interface MyAttempt {
  id: string;
  quizTitle: string;
  status: string;
  score: number | null;
  max_score: number | null;
  submitted_at: string | null;
}

export const StudentResultsPage: React.FC = () => {
  const { profile, isDemoMode } = useAuth();
  const [rows, setRows] = useState<MyAttempt[]>([]);

  useEffect(() => {
    const load = async () => {
      if (isDemoMode) {
        setRows([
          {
            id: 'demo-att-1',
            quizTitle: 'Photosynthesis Check',
            status: 'graded',
            score: 9,
            max_score: 10,
            submitted_at: new Date().toISOString(),
          },
        ]);
        return;
      }
      if (!supabase || !profile) return;
      const { data } = await supabase
        .from('quiz_attempts')
        .select('id, status, score, max_score, submitted_at, quiz_assignments(quizzes(title))')
        .eq('student_id', profile.id)
        .order('started_at', { ascending: false });

      if (data) {
        setRows(
          data.map((r) => {
            const qa = r.quiz_assignments as unknown as { quizzes?: { title?: string } } | null;
            return {
              id: r.id,
              quizTitle: qa?.quizzes?.title || 'Quiz',
              status: r.status,
              score: r.score,
              max_score: r.max_score,
              submitted_at: r.submitted_at,
            };
          })
        );
      }
    };
    void load();
  }, [profile?.id, isDemoMode]);

  return (
    <div className="card table-wrap">
      <h1 style={{ marginTop: 0, fontSize: '1.35rem' }}>My Quiz Results</h1>
      <table>
        <thead>
          <tr>
            <th>Quiz</th>
            <th>Status</th>
            <th>Score</th>
            <th>Submitted</th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr><td colSpan={4}>No quiz submissions yet.</td></tr>
          ) : (
            rows.map((r) => (
              <tr key={r.id}>
                <td>{r.quizTitle}</td>
                <td><StatusBadge status={r.status} /></td>
                <td>{r.score !== null ? `${r.score} / ${r.max_score ?? 10}` : 'Pending'}</td>
                <td>{r.submitted_at ? new Date(r.submitted_at).toLocaleString() : 'In progress'}</td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
};
