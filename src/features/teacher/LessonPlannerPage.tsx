import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Sparkles } from 'lucide-react';
import { useAuth } from '../../app/AuthContext';
import { supabase } from '../../lib/supabase';
import { DEMO_IDS } from '../../lib/demoStore';

interface ClassOption {
  id: string;
  name: string;
  subject: string;
  education_level: string;
}

export const LessonPlannerPage: React.FC = () => {
  const { profile, isDemoMode } = useAuth();
  const navigate = useNavigate();

  const [classes, setClasses] = useState<ClassOption[]>([]);
  const [classId, setClassId] = useState('');
  const [subject, setSubject] = useState('Biology');
  const [topic, setTopic] = useState('Photosynthesis');
  const [educationLevel, setEducationLevel] = useState('Secondary');
  const [abilityContext, setAbilityContext] = useState('Mixed prior knowledge; some learners need vocabulary support');
  const [duration, setDuration] = useState(40);
  const [goalsText, setGoalsText] = useState(
    'Explain how plants use light energy\nIdentify the inputs and outputs of photosynthesis'
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const load = async () => {
      if (isDemoMode) {
        const list = [
          { id: DEMO_IDS.classId, name: 'Biology 10A', subject: 'Biology', education_level: 'Secondary' },
        ];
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
        setSubject(data[0].subject);
        setEducationLevel(data[0].education_level);
      }
    };
    void load();
  }, [profile?.id, isDemoMode]);

  const handleGenerate = async (e: React.FormEvent, useSampleFallback = false) => {
    e.preventDefault();
    setError(null);
    const goals = goalsText
      .split('\n')
      .map((g) => g.trim())
      .filter(Boolean);

    if (!classId || !subject.trim() || !topic.trim() || goals.length === 0) {
      setError('Class, subject, topic, and at least one learning goal are required.');
      return;
    }

    setBusy(true);
    try {
      if (isDemoMode) {
        navigate(`/teacher/materials/${DEMO_IDS.packId}`);
        return;
      }

      if (!useSampleFallback && supabase) {
        const { data, error: fnErr } = await supabase.functions.invoke('generate-lesson-pack', {
          body: {
            class_id: classId,
            subject: subject.trim(),
            topic: topic.trim(),
            learning_goals: goals,
            education_level: educationLevel,
            ability_context: abilityContext.trim(),
            duration_minutes: Number(duration),
          },
        });
        if (fnErr || !data?.lesson_pack?.id) {
          throw new Error(
            fnErr?.message ||
              'Edge Function generate-lesson-pack is not deployed or OPENROUTER_API_KEY is missing. You can save a Sample Draft Pack below to continue editing.'
          );
        }
        navigate(`/teacher/materials/${data.lesson_pack.id}`);
        return;
      }

      // Deterministic draft fallback saved to Supabase so workflow works even before Edge Function deployment
      if (supabase && profile) {
        const s1 = Math.max(5, Math.round(duration * 0.2));
        const s2 = Math.max(5, Math.round(duration * 0.45));
        const s3 = Math.max(5, duration - s1 - s2);
        const { data: pack, error: packErr } = await supabase
          .from('lesson_packs')
          .insert({
            class_id: classId,
            teacher_id: profile.id,
            subject: subject.trim(),
            topic: topic.trim(),
            learning_goals: goals,
            education_level: educationLevel,
            ability_context: abilityContext.trim(),
            planned_duration_minutes: duration,
            lesson_plan: {
              title: `${topic.trim()} — Lesson Pack`,
              summary: `Structured draft lesson plan for ${topic.trim()} (sample template).`,
              total_duration_minutes: duration,
            },
            status: 'draft',
          })
          .select('id')
          .single();

        if (packErr || !pack) throw packErr || new Error('Could not save draft pack.');

        await supabase.from('lesson_sections').insert([
          { lesson_pack_id: pack.id, title: `Starter: Prior Knowledge on ${topic}`, sequence_no: 1, planned_minutes: s1 },
          { lesson_pack_id: pack.id, title: `Core Explanation: ${topic}`, sequence_no: 2, planned_minutes: s2 },
          { lesson_pack_id: pack.id, title: `Differentiated Practice & Exit Check`, sequence_no: 3, planned_minutes: s3 },
        ]);

        await supabase.from('differentiated_activities').insert([
          {
            lesson_pack_id: pack.id,
            tier: 'support',
            learning_goal_refs: [0],
            content: {
              instructions: `Use a guided vocabulary bank and worked example for ${topic}.`,
              scaffolds: ['Word bank', 'Sentence frames'],
              task: `Complete the scaffolded ${topic} organizer.`,
            },
          },
          {
            lesson_pack_id: pack.id,
            tier: 'core',
            learning_goal_refs: [0],
            content: {
              instructions: `Complete the standard classroom activity on ${topic}.`,
              scaffolds: [],
              task: `Explain and apply key concepts of ${topic}.`,
            },
          },
          {
            lesson_pack_id: pack.id,
            tier: 'challenge',
            learning_goal_refs: [0],
            content: {
              instructions: `Extend ${topic} to an unfamiliar scenario with justification.`,
              scaffolds: [],
              task: `Evaluate edge cases and defend your reasoning on ${topic}.`,
            },
          },
        ]);

        navigate(`/teacher/materials/${pack.id}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lesson generation failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card" style={{ maxWidth: 760 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.4rem' }}>
        <Sparkles size={20} color="#2563eb" />
        <h1 style={{ margin: 0, fontSize: '1.35rem' }}>AI Lesson Planner</h1>
      </div>
      <p style={{ margin: '0 0 1rem', color: 'var(--text-muted)', fontSize: '0.88rem' }}>
        Generates a draft lesson plan plus aligned Support, Core, and Challenge activities. Nothing is published until you approve it.
      </p>

      {error && (
        <div className="banner banner-error" style={{ marginBottom: '1rem', flexDirection: 'column', alignItems: 'flex-start' }}>
          <span>{error}</span>
          <button
            type="button"
            className="btn btn-sm"
            onClick={(e) => handleGenerate(e, true)}
            disabled={busy}
          >
            Save Editable Sample Draft Pack Instead
          </button>
        </div>
      )}

      <form onSubmit={(e) => handleGenerate(e, false)}>
        <div className="grid grid-2">
          <div className="form-group">
            <label className="form-label" htmlFor="lp-class">Class</label>
            <select id="lp-class" className="select" value={classId} onChange={(e) => setClassId(e.target.value)} required>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>{c.name} ({c.subject})</option>
              ))}
            </select>
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="lp-level">Education Level</label>
            <input id="lp-level" className="input" value={educationLevel} onChange={(e) => setEducationLevel(e.target.value)} required />
          </div>
        </div>

        <div className="grid grid-2">
          <div className="form-group">
            <label className="form-label" htmlFor="lp-subject">Subject</label>
            <input id="lp-subject" className="input" value={subject} onChange={(e) => setSubject(e.target.value)} required />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="lp-duration">Available Duration (minutes)</label>
            <input
              id="lp-duration"
              type="number"
              min={10}
              max={240}
              className="input"
              value={duration}
              onChange={(e) => setDuration(Number(e.target.value))}
              required
            />
          </div>
        </div>

        <div className="form-group">
          <label className="form-label" htmlFor="lp-topic">Topic</label>
          <input id="lp-topic" className="input" value={topic} onChange={(e) => setTopic(e.target.value)} required />
        </div>

        <div className="form-group">
          <label className="form-label" htmlFor="lp-goals">Learning Goals (one per line)</label>
          <textarea
            id="lp-goals"
            className="textarea"
            value={goalsText}
            onChange={(e) => setGoalsText(e.target.value)}
            required
          />
        </div>

        <div className="form-group">
          <label className="form-label" htmlFor="lp-ability">Student Ability Context</label>
          <input
            id="lp-ability"
            className="input"
            value={abilityContext}
            onChange={(e) => setAbilityContext(e.target.value)}
            required
          />
        </div>

        <button type="submit" className="btn btn-primary" disabled={busy || !classId}>
          <Sparkles size={15} /> {busy ? 'Generating Draft Lesson Pack...' : 'Generate Draft Lesson Pack'}
        </button>
      </form>
    </div>
  );
};
