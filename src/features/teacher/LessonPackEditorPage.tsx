import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CheckCircle2, FileDown, Globe, Save } from 'lucide-react';
import { useAuth } from '../../app/AuthContext';
import { supabase } from '../../lib/supabase';
import { exportLessonPackPdf } from '../../lib/pdfExport';
import { StatusBadge } from '../../components/StatusBadge';
import type { DifferentiationTier } from '../../types/database';

interface SectionRow {
  id: string;
  title: string;
  description: string | null;
  sequence_no: number;
  planned_minutes: number;
}

interface ActivityRow {
  id: string;
  tier: DifferentiationTier;
  content: { instructions?: string; task?: string; scaffolds?: string[] };
}

export const LessonPackEditorPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { isDemoMode } = useAuth();

  const [pack, setPack] = useState<{
    id: string;
    class_id: string;
    className: string;
    subject: string;
    topic: string;
    education_level: string;
    learning_goals: string[];
    planned_duration_minutes: number;
    status: string;
    version: number;
    approved_at: string | null;
  } | null>(null);
  const [sections, setSections] = useState<SectionRow[]>([]);
  const [activities, setActivities] = useState<ActivityRow[]>([]);
  const [activeTier, setActiveTier] = useState<DifferentiationTier>('support');
  const [notice, setNotice] = useState<string | null>(null);

  const load = async () => {
    if (!id) return;
    if (isDemoMode) {
      setPack({
        id,
        class_id: 'demo-cls',
        className: 'Biology 10A',
        subject: 'Biology',
        topic: 'Photosynthesis',
        education_level: 'Secondary',
        learning_goals: ['Explain how plants use light energy', 'Identify inputs and outputs'],
        planned_duration_minutes: 40,
        status: 'published',
        version: 1,
        approved_at: new Date().toISOString(),
      });
      setSections([
        { id: 's1', title: 'Starter: What do plants need?', description: 'Recall prompt', sequence_no: 1, planned_minutes: 5 },
        { id: 's2', title: 'Core Explanation: Inputs & Outputs', description: 'Diagram walkthrough', sequence_no: 2, planned_minutes: 20 },
        { id: 's3', title: 'Guided Practice & Exit Check', description: 'Check for understanding', sequence_no: 3, planned_minutes: 15 },
      ]);
      setActivities([
        {
          id: 'a1',
          tier: 'support',
          content: { instructions: 'Use a labelled diagram and word bank.', task: 'Label inputs and outputs.' },
        },
        {
          id: 'a2',
          tier: 'core',
          content: { instructions: 'Complete the standard explanation.', task: 'Explain the process with a diagram.' },
        },
        {
          id: 'a3',
          tier: 'challenge',
          content: { instructions: 'Apply to a new situation.', task: 'Predict how reduced light affects rate and justify.' },
        },
      ]);
      return;
    }

    if (!supabase) return;
    const [pRes, sRes, aRes] = await Promise.all([
      supabase.from('lesson_packs').select('*, classes(name)').eq('id', id).single(),
      supabase.from('lesson_sections').select('*').eq('lesson_pack_id', id).order('sequence_no'),
      supabase.from('differentiated_activities').select('*').eq('lesson_pack_id', id),
    ]);

    if (pRes.data) {
      const cls = pRes.data.classes as unknown as { name?: string } | null;
      setPack({
        id: pRes.data.id,
        class_id: pRes.data.class_id,
        className: cls?.name || 'Class',
        subject: pRes.data.subject,
        topic: pRes.data.topic,
        education_level: pRes.data.education_level,
        learning_goals: (pRes.data.learning_goals as string[]) || [],
        planned_duration_minutes: pRes.data.planned_duration_minutes,
        status: pRes.data.status,
        version: pRes.data.version,
        approved_at: pRes.data.approved_at,
      });
    }
    if (sRes.data) setSections(sRes.data);
    if (aRes.data) {
      setActivities(
        aRes.data.map((a) => ({
          id: a.id,
          tier: a.tier,
          content: (a.content || {}) as ActivityRow['content'],
        }))
      );
    }
  };

  useEffect(() => {
    void load();
  }, [id, isDemoMode]);

  const currentActivity = activities.find((a) => a.tier === activeTier);

  const saveEdits = async () => {
    if (!pack) return;
    if (isDemoMode) {
      setNotice('Saved draft edits (Demo Mode).');
      return;
    }
    if (!supabase) return;
    await supabase.from('lesson_packs').update({ topic: pack.topic }).eq('id', pack.id);
    if (currentActivity) {
      await supabase
        .from('differentiated_activities')
        .update({ content: currentActivity.content })
        .eq('id', currentActivity.id);
    }
    setNotice('Changes saved. Note: editing approved/published packs returns status to Draft for re-approval.');
    await load();
  };

  const setStatus = async (next: 'approved' | 'published') => {
    if (!pack) return;
    if (next === 'approved' && !window.confirm('Approve this lesson pack and its Support/Core/Challenge tiers?')) return;
    if (isDemoMode) {
      setPack({ ...pack, status: next });
      return;
    }
    if (!supabase) return;
    const { error } = await supabase.from('lesson_packs').update({ status: next }).eq('id', pack.id);
    if (error) setNotice(error.message);
    else {
      setNotice(next === 'approved' ? 'Lesson pack approved.' : 'Lesson pack published to students.');
      await load();
    }
  };

  const handleExportPdf = () => {
    if (!pack) return;
    try {
      exportLessonPackPdf({
        title: `${pack.subject}: ${pack.topic}`,
        subject: pack.subject,
        topic: pack.topic,
        className: pack.className,
        educationLevel: pack.education_level,
        status: pack.status,
        approvedAt: pack.approved_at,
        learningGoals: pack.learning_goals,
        sections,
        activities,
      });
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'PDF export error.');
    }
  };

  if (!pack) return <div className="card">Loading lesson pack...</div>;

  return (
    <>
      <div className="card" style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <h1 style={{ margin: 0, fontSize: '1.3rem' }}>{pack.topic}</h1>
            <StatusBadge status={pack.status} />
            <span className="badge badge-archived">v{pack.version}</span>
          </div>
          <div style={{ color: 'var(--text-muted)', fontSize: '0.86rem' }}>
            {pack.className} • {pack.subject} • {pack.planned_duration_minutes} min
          </div>
        </div>

        <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-sm" onClick={saveEdits}><Save size={14} /> Save Draft</button>
          {pack.status === 'draft' && (
            <button type="button" className="btn btn-sm btn-primary" onClick={() => setStatus('approved')}>
              <CheckCircle2 size={14} /> Approve
            </button>
          )}
          {pack.status === 'approved' && (
            <button type="button" className="btn btn-sm btn-success" onClick={() => setStatus('published')}>
              <Globe size={14} /> Publish to Class
            </button>
          )}
          <button
            type="button"
            className="btn btn-sm"
            onClick={handleExportPdf}
            disabled={pack.status !== 'approved' && pack.status !== 'published'}
            title="Only approved or published packs can be exported"
          >
            <FileDown size={14} /> Export PDF
          </button>
          <Link to={`/teacher/lessons/${pack.id}/continue`} className="btn btn-sm">
            Lesson Continuation
          </Link>
        </div>
      </div>

      {notice && <div className="banner banner-info">{notice}</div>}

      <div className="card">
        <h2 style={{ marginTop: 0, fontSize: '1.02rem' }}>Shared Learning Goals (Preserved Across All Tiers)</h2>
        <ul style={{ margin: 0, paddingLeft: '1.2rem' }}>
          {pack.learning_goals.map((g, idx) => (
            <li key={idx}>{g}</li>
          ))}
        </ul>
      </div>

      <div className="grid grid-2">
        <div className="card">
          <h2 style={{ marginTop: 0, fontSize: '1.02rem' }}>Timed Lesson Sections</h2>
          {sections.map((s) => (
            <div key={s.id} style={{ padding: '0.6rem', border: '1px solid var(--border)', borderRadius: 8, marginBottom: '0.5rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <strong>{s.sequence_no}. {s.title}</strong>
                <span>{s.planned_minutes} min</span>
              </div>
              {s.description && <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>{s.description}</div>}
            </div>
          ))}
        </div>

        <div className="card">
          <h2 style={{ marginTop: 0, fontSize: '1.02rem' }}>Differentiated Activities</h2>
          <div className="tabs" style={{ marginBottom: '0.85rem' }}>
            {(['support', 'core', 'challenge'] as DifferentiationTier[]).map((t) => (
              <button
                key={t}
                type="button"
                className={`tab-btn ${activeTier === t ? 'active' : ''}`}
                onClick={() => setActiveTier(t)}
                style={{ textTransform: 'capitalize' }}
              >
                {t}
              </button>
            ))}
          </div>

          {currentActivity ? (
            <>
              <div className="form-group">
                <label className="form-label">Instructions ({activeTier})</label>
                <textarea
                  className="textarea"
                  value={currentActivity.content.instructions || ''}
                  onChange={(e) =>
                    setActivities((prev) =>
                      prev.map((a) =>
                        a.tier === activeTier ? { ...a, content: { ...a.content, instructions: e.target.value } } : a
                      )
                    )
                  }
                />
              </div>
              <div className="form-group">
                <label className="form-label">Task ({activeTier})</label>
                <textarea
                  className="textarea"
                  value={currentActivity.content.task || ''}
                  onChange={(e) =>
                    setActivities((prev) =>
                      prev.map((a) =>
                        a.tier === activeTier ? { ...a, content: { ...a.content, task: e.target.value } } : a
                      )
                    )
                  }
                />
              </div>
            </>
          ) : (
            <p style={{ color: 'var(--text-muted)' }}>No activity found for {activeTier}.</p>
          )}
        </div>
      </div>
    </>
  );
};
