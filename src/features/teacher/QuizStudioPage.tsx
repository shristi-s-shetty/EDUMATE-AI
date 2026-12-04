import React, { useEffect, useState } from 'react';
import { CheckCircle2, ClipboardList, FileDown, Globe, Sparkles } from 'lucide-react';
import { useAuth } from '../../app/AuthContext';
import { supabase } from '../../lib/supabase';
import { buildSampleQuizQuestions, DEMO_IDS } from '../../lib/demoStore';
import { exportQuizPdf } from '../../lib/pdfExport';
import { StatusBadge } from '../../components/StatusBadge';
import type { QuizDifficulty, QuizFormCode, QuizQuestionWithKey } from '../../types/database';

interface ClassOpt {
  id: string;
  name: string;
  subject: string;
  education_level: string;
}

export const QuizStudioPage: React.FC = () => {
  const { profile, isDemoMode } = useAuth();
  const [classes, setClasses] = useState<ClassOpt[]>([]);
  const [classId, setClassId] = useState('');
  const [title, setTitle] = useState('Photosynthesis Check');
  const [topic, setTopic] = useState('Photosynthesis');
  const [difficulty, setDifficulty] = useState<QuizDifficulty>('intermediate');
  const [dueAt, setDueAt] = useState(() => new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 16));
  const [timeLimit, setTimeLimit] = useState(15);
  const [goalsText, setGoalsText] = useState('Identify inputs and outputs\nExplain how plants use light energy');

  const [quizId, setQuizId] = useState<string | null>(null);
  const [quizStatus, setQuizStatus] = useState<string>('draft');
  const [activeForm, setActiveForm] = useState<QuizFormCode>('A');
  const [forms, setForms] = useState<Record<QuizFormCode, QuizQuestionWithKey[]>>({
    A: buildSampleQuizQuestions('A', 'Photosynthesis'),
    B: buildSampleQuizQuestions('B', 'Photosynthesis'),
    C: buildSampleQuizQuestions('C', 'Photosynthesis'),
  });
  const [assignmentMode, setAssignmentMode] = useState<'rotating_forms' | 'same_form'>('rotating_forms');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    const load = async () => {
      if (isDemoMode) {
        const list = [{ id: DEMO_IDS.classId, name: 'Biology 10A', subject: 'Biology', education_level: 'Secondary' }];
        setClasses(list);
        setClassId(list[0].id);
        return;
      }
      if (!supabase || !profile) return;
      const { data } = await supabase
        .from('classes')
        .select('id, name, subject, education_level')
        .eq('teacher_id', profile.id);
      if (data && data.length > 0) {
        setClasses(data);
        setClassId(data[0].id);
      }
    };
    void load();
  }, [profile?.id, isDemoMode]);

  const handleGenerateAI = async () => {
    setNotice(null);
    setBusy(true);
    const goals = goalsText.split('\n').map((s) => s.trim()).filter(Boolean);
    const cls = classes.find((c) => c.id === classId);

    try {
      if (isDemoMode) {
        setForms({
          A: buildSampleQuizQuestions('A', topic),
          B: buildSampleQuizQuestions('B', topic),
          C: buildSampleQuizQuestions('C', topic),
        });
        setQuizId(DEMO_IDS.quizId);
        setQuizStatus('draft');
        setNotice('Sample A/B/C forms (10 questions each) loaded in Demo Mode.');
        return;
      }

      if (supabase) {
        const { data, error } = await supabase.functions.invoke('generate-quiz-forms', {
          body: {
            class_id: classId,
            title,
            subject: cls?.subject || 'General',
            topic,
            education_level: cls?.education_level || 'Secondary',
            learning_goals: goals,
            difficulty,
            due_at: dueAt ? new Date(dueAt).toISOString() : null,
            time_limit_minutes: timeLimit,
          },
        });
        if (error || !data?.quiz?.id) {
          throw new Error(
            error?.message ||
              'generate-quiz-forms Edge Function is not deployed or OPENROUTER_API_KEY is missing. Click "Save Editable 3-Form Draft" to use the local A/B/C builder.'
          );
        }

        const { data: qfRows } = await supabase
          .from('quiz_forms')
          .select('form_code, questions')
          .eq('quiz_id', data.quiz.id);

        if (qfRows) {
          const next = { ...forms };
          qfRows.forEach((r) => {
            next[r.form_code] = r.questions as QuizQuestionWithKey[];
          });
          setForms(next);
        }
        setQuizId(data.quiz.id);
        setQuizStatus('draft');
        setNotice('AI draft quiz (Forms A, B, C — 10 questions each) saved.');
      }
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Quiz AI generation failed.');
    } finally {
      setBusy(false);
    }
  };

  const saveDraftForms = async () => {
    setNotice(null);
    if (!classId) return;
    if (forms.A.length !== 10 || forms.B.length !== 10 || forms.C.length !== 10) {
      setNotice('Forms A, B, and C must each contain exactly 10 questions.');
      return;
    }

    if (isDemoMode) {
      setQuizId(DEMO_IDS.quizId);
      setNotice('Saved draft quiz forms in Demo Mode.');
      return;
    }

    if (!supabase || !profile) return;
    const goals = goalsText.split('\n').map((s) => s.trim()).filter(Boolean);

    if (!quizId) {
      const { data: quiz, error } = await supabase
        .from('quizzes')
        .insert({
          class_id: classId,
          teacher_id: profile.id,
          title,
          topic,
          learning_goals: goals,
          difficulty,
          status: 'draft',
          due_at: dueAt ? new Date(dueAt).toISOString() : null,
          time_limit_minutes: timeLimit,
        })
        .select('id')
        .single();
      if (error || !quiz) {
        setNotice(error?.message || 'Failed to save draft quiz.');
        return;
      }

      const { error: fErr } = await supabase.from('quiz_forms').insert(
        (['A', 'B', 'C'] as QuizFormCode[]).map((code) => ({
          quiz_id: quiz.id,
          form_code: code,
          questions: forms[code],
        }))
      );
      if (fErr) {
        setNotice(fErr.message);
        return;
      }
      setQuizId(quiz.id);
      setQuizStatus('draft');
      setNotice('Draft quiz with Forms A, B, and C saved to Supabase.');
    } else {
      for (const code of ['A', 'B', 'C'] as QuizFormCode[]) {
        await supabase
          .from('quiz_forms')
          .update({ questions: forms[code] })
          .eq('quiz_id', quizId)
          .eq('form_code', code);
      }
      setNotice('Updated quiz forms saved.');
    }
  };

  const approveAndPublish = async (next: 'approved' | 'published') => {
    if (!quizId) {
      setNotice('Save the draft quiz first.');
      return;
    }
    if (isDemoMode) {
      setQuizStatus(next);
      return;
    }
    if (!supabase) return;
    const { error } = await supabase.from('quizzes').update({ status: next }).eq('id', quizId);
    if (error) {
      setNotice(error.message);
      return;
    }

    if (next === 'published') {
      await supabase.from('quiz_assignments').upsert(
        {
          quiz_id: quizId,
          class_id: classId,
          form_assignment_mode: assignmentMode,
          selected_form_code: assignmentMode === 'same_form' ? activeForm : null,
          is_open: true,
        },
        { onConflict: 'quiz_id,class_id' }
      );
    }

    setQuizStatus(next);
    setNotice(next === 'approved' ? 'Quiz approved.' : 'Quiz published and assigned to class.');
  };

  const clsName = classes.find((c) => c.id === classId)?.name || 'Class';

  return (
    <>
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <ClipboardList size={20} color="#2563eb" />
            <h1 style={{ margin: 0, fontSize: '1.35rem' }}>Quiz Studio (Forms A, B &amp; C)</h1>
            <StatusBadge status={quizStatus} />
          </div>

          <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-sm" onClick={saveDraftForms}>Save Draft</button>
            {quizStatus === 'draft' && (
              <button type="button" className="btn btn-sm btn-primary" onClick={() => approveAndPublish('approved')}>
                <CheckCircle2 size={14} /> Approve
              </button>
            )}
            {quizStatus === 'approved' && (
              <button type="button" className="btn btn-sm btn-success" onClick={() => approveAndPublish('published')}>
                <Globe size={14} /> Publish &amp; Assign
              </button>
            )}
            <button
              type="button"
              className="btn btn-sm"
              disabled={quizStatus !== 'approved' && quizStatus !== 'published'}
              onClick={() =>
                exportQuizPdf({
                  title,
                  topic,
                  className: clsName,
                  difficulty,
                  status: quizStatus,
                  formCode: activeForm,
                  questions: forms[activeForm],
                  includeAnswerKey: true,
                })
              }
            >
              <FileDown size={14} /> Export Form {activeForm} PDF
            </button>
          </div>
        </div>
      </div>

      {notice && <div className="banner banner-info">{notice}</div>}

      <div className="card">
        <div className="grid grid-3">
          <div className="form-group">
            <label className="form-label">Class</label>
            <select className="select" value={classId} onChange={(e) => setClassId(e.target.value)}>
              {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div className="form-group">
            <label className="form-label">Quiz Title</label>
            <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} />
          </div>
          <div className="form-group">
            <label className="form-label">Difficulty (Independent of A/B/C)</label>
            <select className="select" value={difficulty} onChange={(e) => setDifficulty(e.target.value as QuizDifficulty)}>
              <option value="beginner">Beginner</option>
              <option value="intermediate">Intermediate</option>
              <option value="advanced">Advanced</option>
              <option value="mixed">Mixed</option>
            </select>
          </div>
        </div>

        <div className="grid grid-3">
          <div className="form-group">
            <label className="form-label">Topic</label>
            <input className="input" value={topic} onChange={(e) => setTopic(e.target.value)} />
          </div>
          <div className="form-group">
            <label className="form-label">Due Date</label>
            <input type="datetime-local" className="input" value={dueAt} onChange={(e) => setDueAt(e.target.value)} />
          </div>
          <div className="form-group">
            <label className="form-label">Form Assignment Mode</label>
            <select
              className="select"
              value={assignmentMode}
              onChange={(e) => setAssignmentMode(e.target.value as 'rotating_forms' | 'same_form')}
            >
              <option value="rotating_forms">Rotating Forms (A/B/C)</option>
              <option value="same_form">Same Form ({activeForm})</option>
            </select>
          </div>
        </div>

        <div className="grid grid-2">
          <div className="form-group">
            <label className="form-label">Learning Goals</label>
            <textarea className="textarea" value={goalsText} onChange={(e) => setGoalsText(e.target.value)} />
          </div>
          <div className="form-group">
            <label className="form-label">Time Limit (minutes)</label>
            <input
              type="number"
              min={5}
              className="input"
              value={timeLimit}
              onChange={(e) => setTimeLimit(Number(e.target.value))}
            />
            <button type="button" className="btn btn-primary" style={{ marginTop: '0.75rem' }} onClick={handleGenerateAI} disabled={busy}>
              <Sparkles size={15} /> {busy ? 'Generating 30 Questions...' : 'Generate Equivalent Forms A/B/C'}
            </button>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="tabs" style={{ marginBottom: '0.9rem' }}>
          {(['A', 'B', 'C'] as QuizFormCode[]).map((code) => (
            <button
              key={code}
              type="button"
              className={`tab-btn ${activeForm === code ? 'active' : ''}`}
              onClick={() => setActiveForm(code)}
            >
              Form {code} ({forms[code].length} questions)
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          {forms[activeForm].map((q, qIdx) => (
            <div key={q.id} style={{ padding: '0.75rem', border: '1px solid var(--border)', borderRadius: 8 }}>
              <div className="form-group">
                <label className="form-label">Question {qIdx + 1} ({q.type})</label>
                <input
                  className="input"
                  value={q.prompt}
                  onChange={(e) =>
                    setForms((prev) => ({
                      ...prev,
                      [activeForm]: prev[activeForm].map((item, i) =>
                        i === qIdx ? { ...item, prompt: e.target.value } : item
                      ),
                    }))
                  }
                />
              </div>
              <div className="grid grid-2">
                {q.options.map((opt, oIdx) => (
                  <div key={oIdx} style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                    <input
                      type="radio"
                      name={`correct-${activeForm}-${q.id}`}
                      checked={q.correct_option === oIdx}
                      onChange={() =>
                        setForms((prev) => ({
                          ...prev,
                          [activeForm]: prev[activeForm].map((item, i) =>
                            i === qIdx ? { ...item, correct_option: oIdx } : item
                          ),
                        }))
                      }
                      aria-label={`Correct option ${oIdx + 1}`}
                    />
                    <input
                      className="input"
                      value={opt}
                      onChange={(e) =>
                        setForms((prev) => ({
                          ...prev,
                          [activeForm]: prev[activeForm].map((item, i) =>
                            i === qIdx
                              ? { ...item, options: item.options.map((o, j) => (j === oIdx ? e.target.value : o)) }
                              : item
                          ),
                        }))
                      }
                    />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </>
  );
};
