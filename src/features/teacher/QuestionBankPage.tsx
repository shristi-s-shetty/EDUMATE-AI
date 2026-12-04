import React, { useEffect, useState } from 'react';
import { useAuth } from '../../app/AuthContext';
import { supabase } from '../../lib/supabase';
import type { QuestionDifficulty, QuestionType } from '../../types/database';

interface BankQuestion {
  id: string;
  subject: string;
  topic: string;
  learning_goal: string;
  difficulty: QuestionDifficulty;
  question_type: QuestionType;
  prompt: string;
  options: string[];
  correct_answer: unknown;
  explanation: string | null;
}

export const QuestionBankPage: React.FC = () => {
  const { profile, isDemoMode } = useAuth();
  const [items, setItems] = useState<BankQuestion[]>([]);
  const [subject, setSubject] = useState('Biology');
  const [topic, setTopic] = useState('Photosynthesis');
  const [learningGoal, setLearningGoal] = useState('Identify inputs and outputs');
  const [difficulty, setDifficulty] = useState<QuestionDifficulty>('intermediate');
  const [prompt, setPrompt] = useState('');
  const [optA, setOptA] = useState('');
  const [optB, setOptB] = useState('');
  const [optC, setOptC] = useState('');
  const [optD, setOptD] = useState('');
  const [correctIdx, setCorrectIdx] = useState(0);
  const [explanation, setExplanation] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  const load = async () => {
    if (isDemoMode) {
      setItems([
        {
          id: 'qb-1',
          subject: 'Biology',
          topic: 'Photosynthesis',
          learning_goal: 'Identify inputs and outputs',
          difficulty: 'intermediate',
          question_type: 'mcq',
          prompt: 'Which gas do plants take in for photosynthesis?',
          options: ['Oxygen', 'Carbon dioxide', 'Nitrogen', 'Hydrogen'],
          correct_answer: 1,
          explanation: 'Carbon dioxide is one of the inputs required for photosynthesis.',
        },
      ]);
      return;
    }
    if (!supabase || !profile) return;
    const { data } = await supabase
      .from('question_bank')
      .select('*')
      .eq('teacher_id', profile.id)
      .order('created_at', { ascending: false });
    if (data) setItems(data as unknown as BankQuestion[]);
  };

  useEffect(() => {
    void load();
  }, [profile?.id, isDemoMode]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !prompt.trim()) return;
    const options = [optA, optB, optC, optD].map((s) => s.trim()).filter(Boolean);
    if (options.length < 2) {
      setNotice('Provide at least two answer options.');
      return;
    }

    if (isDemoMode) {
      setItems((prev) => [
        {
          id: `qb-${Date.now()}`,
          subject,
          topic,
          learning_goal: learningGoal,
          difficulty,
          question_type: 'mcq',
          prompt: prompt.trim(),
          options,
          correct_answer: correctIdx,
          explanation: explanation.trim() || null,
        },
        ...prev,
      ]);
    } else if (supabase) {
      const { error } = await supabase.from('question_bank').insert({
        teacher_id: profile.id,
        subject: subject.trim(),
        topic: topic.trim(),
        learning_goal: learningGoal.trim(),
        difficulty,
        question_type: 'mcq',
        prompt: prompt.trim(),
        options,
        correct_answer: correctIdx,
        explanation: explanation.trim() || null,
      });
      if (error) {
        setNotice(error.message);
        return;
      }
      await load();
    }

    setPrompt('');
    setOptA('');
    setOptB('');
    setOptC('');
    setOptD('');
    setExplanation('');
    setNotice('Question saved to private teacher question bank.');
  };

  return (
    <>
      <div className="flex flex-col gap-gutter-xs">
        <h1 className="font-headline text-headline-lg text-light-on-surface">Question Bank</h1>
        <p className="font-body text-body-md text-light-on-surface-variant">
          Private teacher-only repository of reusable questions and answer keys. Students never have access to this table.
        </p>
      </div>

      {notice && <div className="p-gutter-md rounded-md bg-blue-tint text-on-blue-tint text-body-sm">{notice}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
        <form
          onSubmit={handleAdd}
          className="lg:col-span-5 bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg shadow-sm flex flex-col gap-gutter-sm"
        >
          <h2 className="font-headline text-headline-sm">Add Question</h2>
          <div className="grid grid-cols-2 gap-gutter-sm">
            <input className="rounded border border-light-outline-variant px-gutter-sm py-gutter-xs" value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Subject" required />
            <input className="rounded border border-light-outline-variant px-gutter-sm py-gutter-xs" value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="Topic" required />
          </div>
          <input className="rounded border border-light-outline-variant px-gutter-sm py-gutter-xs" value={learningGoal} onChange={(e) => setLearningGoal(e.target.value)} placeholder="Learning goal" required />
          <select className="rounded border border-light-outline-variant px-gutter-sm py-gutter-xs" value={difficulty} onChange={(e) => setDifficulty(e.target.value as QuestionDifficulty)}>
            <option value="beginner">Beginner</option>
            <option value="intermediate">Intermediate</option>
            <option value="advanced">Advanced</option>
          </select>
          <textarea className="rounded border border-light-outline-variant px-gutter-sm py-gutter-xs" rows={2} value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder="Question prompt" required />
          <div className="grid grid-cols-2 gap-gutter-xs">
            <input className="rounded border border-light-outline-variant px-gutter-sm py-gutter-xs" value={optA} onChange={(e) => setOptA(e.target.value)} placeholder="Option A" required />
            <input className="rounded border border-light-outline-variant px-gutter-sm py-gutter-xs" value={optB} onChange={(e) => setOptB(e.target.value)} placeholder="Option B" required />
            <input className="rounded border border-light-outline-variant px-gutter-sm py-gutter-xs" value={optC} onChange={(e) => setOptC(e.target.value)} placeholder="Option C" />
            <input className="rounded border border-light-outline-variant px-gutter-sm py-gutter-xs" value={optD} onChange={(e) => setOptD(e.target.value)} placeholder="Option D" />
          </div>
          <select className="rounded border border-light-outline-variant px-gutter-sm py-gutter-xs" value={correctIdx} onChange={(e) => setCorrectIdx(Number(e.target.value))}>
            <option value={0}>Correct: Option A</option>
            <option value={1}>Correct: Option B</option>
            <option value={2}>Correct: Option C</option>
            <option value={3}>Correct: Option D</option>
          </select>
          <input className="rounded border border-light-outline-variant px-gutter-sm py-gutter-xs" value={explanation} onChange={(e) => setExplanation(e.target.value)} placeholder="Answer explanation (teacher/review)" />
          <button type="submit" className="px-gutter-lg py-gutter-sm rounded bg-light-primary text-light-on-primary font-label text-label-lg">
            Save to Question Bank
          </button>
        </form>

        <div className="lg:col-span-7 bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
          <h2 className="font-headline text-headline-sm">Saved Questions ({items.length})</h2>
          {items.map((q) => (
            <div key={q.id} className="p-gutter-md rounded border border-light-outline-variant flex flex-col gap-gutter-xs">
              <div className="flex items-center justify-between">
                <span className="font-label text-label-sm text-light-tertiary">{q.subject} • {q.topic}</span>
                <span className="px-gutter-sm py-0.5 rounded-full bg-blue-tint text-on-blue-tint font-label text-label-sm capitalize">{q.difficulty}</span>
              </div>
              <strong className="font-title text-title-md">{q.prompt}</strong>
              <div className="font-body text-body-sm text-light-on-surface-variant">
                Options: {q.options.join(' | ')}
              </div>
              {q.explanation && <div className="font-body text-body-sm text-light-secondary">Explanation: {q.explanation}</div>}
            </div>
          ))}
        </div>
      </div>
    </>
  );
};
