import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAuth } from '../../app/AuthContext';
import { supabase } from '../../lib/supabase';
import { buildSampleQuizQuestions } from '../../lib/demoStore';
import type { SanitizedQuizQuestion } from '../../types/database';

export const StudentQuizAttemptPage: React.FC = () => {
  const { assignmentId } = useParams<{ assignmentId: string }>();
  const { profile, isDemoMode } = useAuth();

  const [attemptId, setAttemptId] = useState<string | null>(null);
  const [status, setStatus] = useState<'idle' | 'in_progress' | 'graded'>('idle');
  const [quizTitle, setQuizTitle] = useState('Quiz Assessment');
  const [questions, setQuestions] = useState<SanitizedQuizQuestion[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [flagged, setFlagged] = useState<Record<string, boolean>>({});
  const [secondsLeft, setSecondsLeft] = useState(15 * 60);
  const [score, setScore] = useState<{ score: number; max_score: number } | null>(null);
  const [warnings, setWarnings] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const loadMeta = async () => {
      if (!assignmentId || isDemoMode || !supabase) return;
      const { data } = await supabase
        .from('quiz_assignments')
        .select('quizzes(title, time_limit_minutes)')
        .eq('id', assignmentId)
        .maybeSingle();
      const q = data?.quizzes as unknown as { title?: string; time_limit_minutes?: number | null } | null;
      if (q?.title) setQuizTitle(q.title);
      if (q?.time_limit_minutes) setSecondsLeft(q.time_limit_minutes * 60);
    };
    void loadMeta();
  }, [assignmentId, isDemoMode]);

  const startAttempt = async () => {
    setError(null);
    if (document.documentElement.requestFullscreen) {
      document.documentElement.requestFullscreen().then(() => setIsFullscreen(true)).catch(() => setIsFullscreen(false));
    }

    if (isDemoMode) {
      const sample = buildSampleQuizQuestions('A', 'Photosynthesis').map(
        ({ correct_option: _c, explanation: _e, ...rest }) => rest
      );
      setAttemptId('demo-attempt-1');
      setQuestions(sample);
      setStatus('in_progress');
      return;
    }

    if (!supabase || !assignmentId) return;
    try {
      const { data: att, error: startErr } = await supabase.rpc('start_quiz_attempt', {
        p_quiz_assignment_id: assignmentId,
      });
      if (startErr || !att) throw startErr || new Error('Could not start quiz.');

      setAttemptId(att.id);
      setWarnings(att.visibility_warning_count || 0);

      if (att.status === 'graded' || att.status === 'submitted') {
        setStatus('graded');
        setScore({ score: att.score ?? 0, max_score: att.max_score ?? 10 });
        return;
      }

      const { data: qs, error: qErr } = await supabase.rpc('get_student_quiz_questions', {
        p_attempt_id: att.id,
      });
      if (qErr) throw qErr;
      setQuestions((qs as SanitizedQuizQuestion[]) || []);
      setStatus('in_progress');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load quiz.');
    }
  };

  // Countdown timer
  useEffect(() => {
    if (status !== 'in_progress') return;
    const timer = window.setInterval(() => {
      setSecondsLeft((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [status]);

  // Tab visibility & fullscreen exit monitoring (honest limited signal, never claimed foolproof)
  useEffect(() => {
    if (status !== 'in_progress' || !attemptId) return;

    const logWarning = async (eventType: 'visibility_hidden' | 'fullscreen_exit') => {
      if (isDemoMode) {
        setWarnings((w) => w + 1);
      } else if (supabase) {
        const { data } = await supabase.rpc('record_visibility_warning', {
          p_attempt_id: attemptId,
          p_event_type: eventType,
        });
        if (typeof data === 'number') setWarnings(data);
      }
    };

    const onVisChange = () => {
      if (document.hidden) void logWarning('visibility_hidden');
    };

    const onFullscreenChange = () => {
      const active = Boolean(document.fullscreenElement);
      setIsFullscreen(active);
      if (!active) void logWarning('fullscreen_exit');
    };

    document.addEventListener('visibilitychange', onVisChange);
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => {
      document.removeEventListener('visibilitychange', onVisChange);
      document.removeEventListener('fullscreenchange', onFullscreenChange);
    };
  }, [status, attemptId, isDemoMode]);

  const selectOption = async (questionId: string, optionIdx: number) => {
    setAnswers((prev) => ({ ...prev, [questionId]: optionIdx }));
    if (isDemoMode || !supabase || !attemptId) return;

    await supabase.from('quiz_answers').upsert(
      { attempt_id: attemptId, question_id: questionId, answer: optionIdx },
      { onConflict: 'attempt_id,question_id' }
    );
  };

  const handleSubmit = async () => {
    if (!attemptId || !window.confirm('Submit your quiz answers now? You cannot edit after submitting.')) return;
    setError(null);
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => undefined);
    }

    try {
      if (isDemoMode) {
        const correct = questions.filter((q) => answers[q.id] === 1).length;
        setScore({ score: correct, max_score: questions.length });
        setStatus('graded');
        return;
      }

      if (!supabase) return;
      const { data: graded, error: subErr } = await supabase.rpc('submit_quiz_attempt', {
        p_attempt_id: attemptId,
      });
      if (subErr || !graded) throw subErr || new Error('Submission failed.');
      setScore({ score: graded.score ?? 0, max_score: graded.max_score ?? 10 });
      setStatus('graded');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit quiz.');
    }
  };

  const formatTimer = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const currentQ = questions[currentIdx];

  return (
    <div className="min-h-screen flex flex-col bg-light-surface text-light-on-surface font-body">
      {/* Focused Assessment Top Bar (No Root Sidebar) */}
      <header className="min-h-16 py-gutter-sm bg-sidebar text-on-sidebar px-gutter-lg flex flex-wrap items-center justify-between gap-gutter-md sticky top-0 z-20">
        <div className="flex items-center gap-gutter-sm min-w-0">
          <div className="w-8 h-8 rounded bg-sidebar-active flex items-center justify-center text-on-sidebar-active shrink-0">
            <span className="material-symbols-outlined text-title-md">school</span>
          </div>
          <div className="flex flex-col min-w-0">
            <span className="font-title text-title-md text-on-sidebar leading-tight truncate">{quizTitle}</span>
            <span className="font-label text-label-sm text-sidebar-muted">{profile?.display_name}</span>
          </div>
        </div>

        <div className="flex items-center gap-gutter-sm shrink-0">
          <div className="flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full bg-light-surface-container-highest/15 border border-sidebar-muted/30">
            <span className="material-symbols-outlined text-title-md text-on-sidebar">timer</span>
            <span className="font-mono text-mono-md text-on-sidebar tabular-nums">{formatTimer(secondsLeft)}</span>
          </div>
          {status === 'in_progress' && (
            <button
              type="button"
              onClick={handleSubmit}
              className="inline-flex items-center gap-gutter-xs px-gutter-lg py-gutter-sm rounded bg-light-primary text-light-on-primary font-label text-label-lg shadow-sm hover:opacity-90"
            >
              Submit
            </button>
          )}
        </div>
      </header>

      {/* Assessment Integrity Warning Banner */}
      <div
        role="alert"
        className="bg-warning-container border-b border-warning/30 px-gutter-lg py-gutter-sm flex items-center justify-center gap-gutter-sm text-on-warning-container"
      >
        <span className="material-symbols-outlined text-title-md">fullscreen</span>
        <span className="font-label text-label-md">
          {isFullscreen
            ? 'Assessment Fullscreen Active — Switching tabs or exiting fullscreen logs a limited visibility signal for your teacher.'
            : `Assessment Notice — Browser visibility changes are logged for your teacher (warnings recorded: ${warnings}).`}
        </span>
      </div>

      <main className="flex-1 p-gutter-lg max-w-5xl w-full mx-auto flex flex-col gap-gutter-lg">
        {error && (
          <div className="p-gutter-md rounded-lg bg-light-error-container text-light-on-error-container font-body text-body-md">
            {error}
          </div>
        )}

        {status === 'idle' && (
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-gutter-xl shadow-sm flex flex-col gap-gutter-md max-w-2xl mx-auto">
            <h1 className="font-headline text-headline-md">{quizTitle}</h1>
            <p className="font-body text-body-md text-light-on-surface-variant">
              This assessment has 10 questions on your assigned form (A, B, or C). Starting will request fullscreen mode and monitor browser tab visibility changes as a limited signal for your teacher.
            </p>
            <div className="flex gap-gutter-sm">
              <button
                type="button"
                onClick={startAttempt}
                className="px-gutter-lg py-gutter-sm rounded bg-light-primary text-light-on-primary font-label text-label-lg"
              >
                Start / Resume Quiz
              </button>
              <Link
                to="/student"
                className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant font-label text-label-lg"
              >
                Back to Dashboard
              </Link>
            </div>
          </div>
        )}

        {status === 'in_progress' && currentQ && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
            {/* Active Question Card */}
            <section className="lg:col-span-8 bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-gutter-xl shadow-sm flex flex-col gap-gutter-lg">
              <div className="flex items-center justify-between gap-gutter-sm">
                <div className="flex items-center gap-gutter-sm">
                  <span className="font-mono text-mono-md text-light-primary tabular-nums">
                    Question {currentIdx + 1} of {questions.length}
                  </span>
                  <span className="px-gutter-sm py-gutter-xs rounded-full bg-blue-tint text-on-blue-tint font-label text-label-sm uppercase">
                    {currentQ.type}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setFlagged((f) => ({ ...f, [currentQ.id]: !f[currentQ.id] }))}
                  className="inline-flex items-center gap-gutter-xs text-light-on-surface-variant font-label text-label-md hover:text-warning"
                >
                  <span className="material-symbols-outlined text-title-md">flag</span>
                  {flagged[currentQ.id] ? 'Flagged' : 'Flag for Review'}
                </button>
              </div>

              <h1 className="font-headline text-headline-sm text-light-on-surface leading-relaxed">
                {currentQ.prompt}
              </h1>

              <fieldset className="flex flex-col gap-gutter-sm">
                <legend className="sr-only">Select one answer</legend>
                {currentQ.options.map((opt, optIdx) => {
                  const chosen = answers[currentQ.id] === optIdx;
                  const letter = String.fromCharCode(65 + optIdx);
                  return (
                    <label
                      key={optIdx}
                      className={`flex items-center gap-gutter-md p-gutter-md rounded-lg cursor-pointer ${
                        chosen
                          ? 'border-2 border-light-primary bg-lavender-tint/50'
                          : 'border border-light-outline-variant bg-light-surface-container-low hover:bg-blue-tint/40'
                      }`}
                    >
                      <input
                        type="radio"
                        name={`q-${currentQ.id}`}
                        checked={chosen}
                        onChange={() => void selectOption(currentQ.id, optIdx)}
                        className="text-light-primary focus:ring-light-primary"
                      />
                      <span className={`font-mono text-mono-md ${chosen ? 'text-light-primary' : 'text-light-on-surface-variant'}`}>
                        {letter}.
                      </span>
                      <span className="font-body text-body-lg text-light-on-surface">{opt}</span>
                    </label>
                  );
                })}
              </fieldset>

              <div className="flex items-center justify-between pt-gutter-md border-t border-light-outline-variant">
                <button
                  type="button"
                  disabled={currentIdx === 0}
                  onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                  className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-label text-label-lg disabled:opacity-50"
                >
                  <span className="material-symbols-outlined text-title-md">arrow_back</span>
                  Previous
                </button>
                {currentIdx < questions.length - 1 ? (
                  <button
                    type="button"
                    onClick={() => setCurrentIdx((i) => Math.min(questions.length - 1, i + 1))}
                    className="inline-flex items-center gap-gutter-xs px-gutter-lg py-gutter-sm rounded bg-light-primary text-light-on-primary font-label text-label-lg shadow-sm"
                  >
                    Next Question
                    <span className="material-symbols-outlined text-title-md">arrow_forward</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleSubmit}
                    className="inline-flex items-center gap-gutter-xs px-gutter-lg py-gutter-sm rounded bg-success text-on-success font-label text-label-lg shadow-sm"
                  >
                    Finish &amp; Submit
                  </button>
                )}
              </div>
            </section>

            {/* Right 4 Cols: Question Navigator */}
            <aside className="lg:col-span-4 bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between">
                <h2 className="font-title text-title-md text-light-on-surface">Question Navigator</h2>
                <span className="font-label text-label-md text-light-secondary tabular-nums">
                  {Object.keys(answers).length} / {questions.length} Answered
                </span>
              </div>

              <div className="grid grid-cols-5 gap-gutter-xs">
                {questions.map((q, idx) => {
                  const isCurrent = idx === currentIdx;
                  const isAnswered = answers[q.id] !== undefined;
                  const isFlagged = flagged[q.id];
                  const cls = isCurrent
                    ? 'border-2 border-light-primary bg-lavender-tint text-on-lavender-tint font-semibold'
                    : isFlagged
                    ? 'bg-warning-container text-on-warning-container'
                    : isAnswered
                    ? 'bg-teal-tint text-on-teal-tint font-semibold'
                    : 'bg-light-surface-container-low text-light-on-surface-variant';
                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => setCurrentIdx(idx)}
                      className={`h-10 rounded font-mono text-mono-md ${cls}`}
                    >
                      {idx + 1}
                    </button>
                  );
                })}
              </div>
            </aside>
          </div>
        )}

        {status === 'graded' && score && (
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-gutter-xl shadow-sm max-w-xl mx-auto flex flex-col gap-gutter-md">
            <h2 className="font-headline text-headline-md text-light-on-surface">Quiz Submitted</h2>
            <p className="font-headline text-headline-lg text-light-secondary tabular-nums">
              Score: {score.score} / {score.max_score}
            </p>
            <Link
              to="/student/results"
              className="self-start px-gutter-lg py-gutter-sm rounded bg-light-primary text-light-on-primary font-label text-label-lg"
            >
              View My Progress
            </Link>
          </div>
        )}
      </main>
    </div>
  );
};
