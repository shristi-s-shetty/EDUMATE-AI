import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { CheckCircle2, Clock } from 'lucide-react';
import { useAuth } from '../../app/AuthContext';
import { supabase } from '../../lib/supabase';
import { allocateContinuationSchedule, type ContinuationScheduleItem } from '../../lib/demoStore';
import { StatusBadge } from '../../components/StatusBadge';

interface SectionItem {
  id: string;
  title: string;
  sequence_no: number;
  planned_minutes: number;
  completed: boolean;
}

export const LessonContinuationPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { profile, isDemoMode } = useAuth();

  const [topic, setTopic] = useState('Lesson');
  const [sections, setSections] = useState<SectionItem[]>([]);
  const [remainingMinutes, setRemainingMinutes] = useState(15);
  const [nextDate, setNextDate] = useState(() => new Date(Date.now() + 86400000).toISOString().slice(0, 10));
  const [nextAvailableMinutes, setNextAvailableMinutes] = useState(20);
  const [planId, setPlanId] = useState<string | null>(null);
  const [planStatus, setPlanStatus] = useState<string>('draft');
  const [schedule, setSchedule] = useState<ContinuationScheduleItem[]>([]);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    const load = async () => {
      if (!id) return;
      if (isDemoMode) {
        setTopic('Photosynthesis');
        setSections([
          { id: 's1', title: 'Starter: What do plants need?', sequence_no: 1, planned_minutes: 5, completed: true },
          { id: 's2', title: 'Core Explanation: Inputs & Outputs', sequence_no: 2, planned_minutes: 20, completed: true },
          { id: 's3', title: 'Guided Practice & Exit Check', sequence_no: 3, planned_minutes: 15, completed: false },
        ]);
        return;
      }
      if (!supabase) return;
      const [pRes, sRes] = await Promise.all([
        supabase.from('lesson_packs').select('topic').eq('id', id).single(),
        supabase.from('lesson_sections').select('*').eq('lesson_pack_id', id).order('sequence_no'),
      ]);
      if (pRes.data) setTopic(pRes.data.topic);
      if (sRes.data) {
        setSections(
          sRes.data.map((s) => ({
            id: s.id,
            title: s.title,
            sequence_no: s.sequence_no,
            planned_minutes: s.planned_minutes,
            completed: s.is_completed,
          }))
        );
      }
    };
    void load();
  }, [id, isDemoMode]);

  const unfinished = sections.filter((s) => !s.completed);
  const preview = allocateContinuationSchedule(unfinished, nextAvailableMinutes);

  const handleSaveContinuation = async () => {
    setNotice(null);
    if (remainingMinutes < 0 || nextAvailableMinutes <= 0) {
      setNotice('Remaining minutes must be >= 0 and next-day duration must be > 0.');
      return;
    }

    if (isDemoMode) {
      setSchedule(preview.schedule);
      setPlanId('demo-plan-1');
      setPlanStatus('draft');
      setNotice('Continuation draft generated deterministically.');
      return;
    }

    if (!supabase || !profile || !id) return;
    // 1. Update section completion flags
    for (const s of sections) {
      await supabase.from('lesson_sections').update({ is_completed: s.completed }).eq('id', s.id);
    }

    // 2. Record lesson_session
    const { data: sessionRow, error: sessErr } = await supabase
      .from('lesson_sessions')
      .insert({
        lesson_pack_id: id,
        teacher_id: profile.id,
        session_date: new Date().toISOString().slice(0, 10),
        remaining_minutes: remainingMinutes,
      })
      .select('id')
      .single();

    if (sessErr || !sessionRow) {
      setNotice(sessErr?.message || 'Failed to save lesson session.');
      return;
    }

    // 3. Record lesson_session_sections
    await supabase.from('lesson_session_sections').insert(
      sections.map((s) => ({
        lesson_session_id: sessionRow.id,
        lesson_section_id: s.id,
        completion_status: s.completed ? 'completed' : 'unfinished',
      }))
    );

    // 4. Build deterministic continuation_plan via DB RPC
    const { data: plan, error: planErr } = await supabase.rpc('create_continuation_plan_from_session', {
      p_session_id: sessionRow.id,
      p_next_session_date: nextDate,
      p_available_minutes: nextAvailableMinutes,
    });

    if (planErr || !plan) {
      setNotice(planErr?.message || 'Failed to create continuation plan.');
      return;
    }

    setPlanId(plan.id);
    setPlanStatus(plan.status);
    setSchedule((plan.schedule as unknown as ContinuationScheduleItem[]) || preview.schedule);
    setNotice('Continuation plan saved as Draft. Review and click Approve when ready.');
  };

  const approvePlan = async () => {
    if (!planId) return;
    if (isDemoMode) {
      setPlanStatus('approved');
      return;
    }
    if (!supabase) return;
    const { error } = await supabase
      .from('continuation_plans')
      .update({ status: 'approved', approved_at: new Date().toISOString() })
      .eq('id', planId);
    if (error) setNotice(error.message);
    else {
      setPlanStatus('approved');
      setNotice('Continuation plan approved.');
    }
  };

  return (
    <>
      <div className="card">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <Clock size={20} color="#2563eb" />
          <h1 style={{ margin: 0, fontSize: '1.3rem' }}>Lesson Continuation: {topic}</h1>
        </div>
        <p style={{ margin: '0.25rem 0 0', color: 'var(--text-muted)', fontSize: '0.88rem' }}>
          Mark completed vs unfinished sections. Only unfinished sections carry forward, fitted deterministically to your next-day minutes.
        </p>
      </div>

      {notice && <div className="banner banner-info">{notice}</div>}

      <div className="grid grid-2">
        <div className="card">
          <h2 style={{ marginTop: 0, fontSize: '1.05rem' }}>1. Mark Section Completion</h2>
          {sections.map((s) => (
            <label
              key={s.id}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '0.6rem',
                border: '1px solid var(--border)',
                borderRadius: 8,
                marginBottom: '0.5rem',
                cursor: 'pointer',
              }}
            >
              <span>
                <input
                  type="checkbox"
                  checked={s.completed}
                  onChange={(e) =>
                    setSections((prev) =>
                      prev.map((item) => (item.id === s.id ? { ...item, completed: e.target.checked } : item))
                    )
                  }
                  style={{ marginRight: '0.5rem' }}
                />
                {s.sequence_no}. {s.title}
              </span>
              <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>{s.planned_minutes} min</span>
            </label>
          ))}

          <div className="grid grid-2" style={{ marginTop: '0.75rem' }}>
            <div className="form-group">
              <label className="form-label" htmlFor="rem-min">Remaining Minutes Today</label>
              <input
                id="rem-min"
                type="number"
                min={0}
                className="input"
                value={remainingMinutes}
                onChange={(e) => setRemainingMinutes(Number(e.target.value))}
              />
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="next-min">Next-Day Available Minutes</label>
              <input
                id="next-min"
                type="number"
                min={5}
                className="input"
                value={nextAvailableMinutes}
                onChange={(e) => setNextAvailableMinutes(Number(e.target.value))}
              />
            </div>
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="next-date">Next Session Date</label>
            <input
              id="next-date"
              type="date"
              className="input"
              value={nextDate}
              onChange={(e) => setNextDate(e.target.value)}
            />
          </div>

          <button type="button" className="btn btn-primary" onClick={handleSaveContinuation}>
            Generate &amp; Save Draft Continuation
          </button>
        </div>

        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
            <h2 style={{ margin: 0, fontSize: '1.05rem' }}>2. Proposed Next-Day Schedule</h2>
            {planId && <StatusBadge status={planStatus} />}
          </div>

          {(schedule.length > 0 ? schedule : preview.schedule).length === 0 ? (
            <div className="banner banner-success">All lesson sections are completed! Nothing needs to carry forward.</div>
          ) : (
            <>
              {preview.hasOverflow && (
                <div className="banner banner-warning" style={{ marginBottom: '0.75rem' }}>
                  Unfinished sections require {preview.totalRequired} min, exceeding {nextAvailableMinutes} min available. Overflow sections are flagged below.
                </div>
              )}

              {(schedule.length > 0 ? schedule : preview.schedule).map((item) => (
                <div
                  key={item.lesson_section_id}
                  style={{
                    padding: '0.6rem',
                    border: '1px solid var(--border)',
                    borderRadius: 8,
                    marginBottom: '0.5rem',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}
                >
                  <div>
                    <strong>{item.title}</strong>
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                      Allocated {item.allocated_minutes} / {item.planned_minutes} min
                    </div>
                  </div>
                  {item.overflow ? <span className="badge badge-danger">Overflow</span> : <span className="badge badge-published">Fits</span>}
                </div>
              ))}

              {planId && planStatus === 'draft' && (
                <button type="button" className="btn btn-success" style={{ marginTop: '0.5rem' }} onClick={approvePlan}>
                  <CheckCircle2 size={15} /> Approve Continuation Plan
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </>
  );
};
