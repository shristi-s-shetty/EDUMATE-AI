import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  ClipboardList,
  Layers,
  Lightbulb,
  Plus,
  Sparkles,
  Users,
} from 'lucide-react';
import { useAuth } from '../../app/AuthContext';
import { supabase } from '../../lib/supabase';
import { DEMO_IDS } from '../../lib/demoStore';
import { StatusBadge } from '../../components/StatusBadge';

interface ClassSummary {
  id: string;
  name: string;
  subject: string;
  education_level: string;
  join_code: string;
}

interface PackSummary {
  id: string;
  topic: string;
  subject: string;
  status: string;
  planned_duration_minutes: number;
  completed_duration_minutes: number;
  created_at: string;
}

interface QuizSummary {
  id: string;
  title: string;
  difficulty: string;
  status: string;
  due_at: string | null;
}

interface PerformanceMetrics {
  averagePercent: number | null;
  masteredPct: number;
  developingPct: number;
  supportPct: number;
  submittedCount: number;
  needsSupportStudents: number;
}

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export const TeacherDashboardPage: React.FC = () => {
  const { profile, isDemoMode } = useAuth();
  const [classes, setClasses] = useState<ClassSummary[]>([]);
  const [enrolledStudentsCount, setEnrolledStudentsCount] = useState<number>(0);
  const [packs, setPacks] = useState<PackSummary[]>([]);
  const [quizzes, setQuizzes] = useState<QuizSummary[]>([]);
  const [perf, setPerf] = useState<PerformanceMetrics>({
    averagePercent: null,
    masteredPct: 0,
    developingPct: 0,
    supportPct: 0,
    submittedCount: 0,
    needsSupportStudents: 0,
  });

  useEffect(() => {
    const load = async () => {
      if (isDemoMode) {
        setClasses([
          {
            id: DEMO_IDS.classId,
            name: 'Biology 10A',
            subject: 'Biology',
            education_level: 'Secondary',
            join_code: 'BIO10A7K',
          },
        ]);
        setEnrolledStudentsCount(18);
        setPacks([
          {
            id: DEMO_IDS.packId,
            topic: 'Photosynthesis & Cellular Energy',
            subject: 'Biology',
            status: 'published',
            planned_duration_minutes: 45,
            completed_duration_minutes: 33,
            created_at: new Date().toISOString(),
          },
        ]);
        setQuizzes([
          {
            id: DEMO_IDS.quizId,
            title: 'Photosynthesis Check',
            difficulty: 'intermediate',
            status: 'published',
            due_at: new Date(Date.now() + 4 * 86400000).toISOString(),
          },
        ]);
        setPerf({
          averagePercent: 78,
          masteredPct: 46,
          developingPct: 34,
          supportPct: 20,
          submittedCount: 18,
          needsSupportStudents: 4,
        });
        return;
      }

      if (!supabase || !profile) return;
      const [clsRes, packRes, quizRes] = await Promise.all([
        supabase
          .from('classes')
          .select('id, name, subject, education_level, join_code')
          .eq('teacher_id', profile.id)
          .order('created_at', { ascending: false }),
        supabase
          .from('lesson_packs')
          .select('id, topic, subject, status, planned_duration_minutes, completed_duration_minutes, created_at')
          .eq('teacher_id', profile.id)
          .order('created_at', { ascending: false })
          .limit(8),
        supabase
          .from('quizzes')
          .select('id, title, difficulty, status, due_at')
          .eq('teacher_id', profile.id)
          .order('created_at', { ascending: false })
          .limit(8),
      ]);

      const classList = clsRes.data ?? [];
      setClasses(classList);
      if (packRes.data) setPacks(packRes.data);
      if (quizRes.data) setQuizzes(quizRes.data);

      // Load real enrollment count across teacher's classes
      if (classList.length > 0) {
        const classIds = classList.map((c) => c.id);
        const { count } = await supabase
          .from('class_members')
          .select('id', { count: 'exact', head: true })
          .in('class_id', classIds)
          .eq('status', 'active');
        setEnrolledStudentsCount(count ?? 0);
      } else {
        setEnrolledStudentsCount(0);
      }

      // Load real quiz performance metrics from quiz_attempts via teacher's quizzes
      const quizIds = (quizRes.data ?? []).map((q) => q.id);
      if (quizIds.length > 0) {
        const { data: assignData } = await supabase
          .from('quiz_assignments')
          .select('id')
          .in('quiz_id', quizIds);

        const assignIds = (assignData ?? []).map((a) => a.id);
        if (assignIds.length > 0) {
          const { data: attemptData } = await supabase
            .from('quiz_attempts')
            .select('score, max_score, status')
            .in('quiz_assignment_id', assignIds)
            .in('status', ['submitted', 'graded']);

          const validAttempts = (attemptData ?? []).filter(
            (a) => typeof a.score === 'number' && typeof a.max_score === 'number' && a.max_score > 0
          );

          if (validAttempts.length > 0) {
            const percentages = validAttempts.map((a) => ((a.score ?? 0) / (a.max_score ?? 10)) * 100);
            const avg = Math.round(percentages.reduce((acc, v) => acc + v, 0) / percentages.length);
            const mastered = percentages.filter((p) => p >= 80).length;
            const developing = percentages.filter((p) => p >= 50 && p < 80).length;
            const support = percentages.filter((p) => p < 50).length;
            const total = validAttempts.length;

            setPerf({
              averagePercent: avg,
              masteredPct: Math.round((mastered / total) * 100),
              developingPct: Math.round((developing / total) * 100),
              supportPct: Math.max(0, 100 - Math.round((mastered / total) * 100) - Math.round((developing / total) * 100)),
              submittedCount: total,
              needsSupportStudents: support,
            });
          }
        }
      }
    };
    void load();
  }, [profile?.id, isDemoMode]);

  const draftCount =
    packs.filter((p) => p.status === 'draft').length + quizzes.filter((q) => q.status === 'draft').length;
  const upcomingDeadlinesCount = quizzes.filter((q) => q.due_at && new Date(q.due_at) > new Date()).length;

  const avgDisplay = perf.averagePercent ?? 0;
  const donutCircumference = 251.2;
  const donutStroke = Math.round((avgDisplay / 100) * donutCircumference);
  const firstName = profile?.display_name?.trim() || 'Educator';
  const todayFormatted = new Date().toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  });

  return (
    <div className="flex flex-col gap-6">
      {/* Welcome Header & Primary Action */}
      <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="font-headline text-2xl sm:text-[1.65rem] font-bold text-light-on-surface m-0">
            {getGreeting()}, {firstName}
          </h1>
          <p className="font-body text-sm text-light-on-surface-variant m-0">
            Your AI Teaching Assistant. Your Classroom. Your Control. • {todayFormatted}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link to="/teacher/classes" className="btn">
            <Plus size={15} /> Create Class
          </Link>
          <Link to="/teacher/lesson-planner" className="btn btn-primary">
            <Sparkles size={15} /> Generate Lesson Plan
          </Link>
        </div>
      </section>

      {/* Stitch Overview Quick Action & Metric Cards */}
      <section aria-label="Overview Actions and Metrics" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <Link
          to="/teacher/lesson-planner"
          className="bg-blue-tint border border-light-outline-variant rounded-xl p-4 hover:shadow-md transition-shadow flex flex-col justify-between gap-3 text-inherit no-underline"
        >
          <div className="w-10 h-10 rounded-lg bg-light-surface-container-lowest flex items-center justify-center text-light-tertiary shadow-sm">
            <BookOpen size={20} />
          </div>
          <div>
            <h2 className="font-title text-base font-semibold text-on-blue-tint m-0">Create Lesson</h2>
            <p className="font-body text-xs text-light-on-surface-variant m-0 mt-0.5">
              Plan mixed-ability sessions
            </p>
          </div>
        </Link>

        <Link
          to="/teacher/materials-library"
          className="bg-teal-tint border border-light-outline-variant rounded-xl p-4 hover:shadow-md transition-shadow flex flex-col justify-between gap-3 text-inherit no-underline"
        >
          <div className="w-10 h-10 rounded-lg bg-light-surface-container-lowest flex items-center justify-center text-light-secondary shadow-sm">
            <Layers size={20} />
          </div>
          <div>
            <h2 className="font-title text-base font-semibold text-on-teal-tint m-0">Materials</h2>
            <p className="font-body text-xs text-light-on-surface-variant m-0 mt-0.5">
              Support, Core &amp; Challenge
            </p>
          </div>
        </Link>

        <Link
          to="/teacher/quiz-studio"
          className="bg-lavender-tint border border-light-outline-variant rounded-xl p-4 hover:shadow-md transition-shadow flex flex-col justify-between gap-3 text-inherit no-underline"
        >
          <div className="w-10 h-10 rounded-lg bg-light-surface-container-lowest flex items-center justify-center text-light-primary shadow-sm">
            <ClipboardList size={20} />
          </div>
          <div>
            <h2 className="font-title text-base font-semibold text-on-lavender-tint m-0">Quiz Studio</h2>
            <p className="font-body text-xs text-light-on-surface-variant m-0 mt-0.5">
              Build A/B/C versions (10 Qs)
            </p>
          </div>
        </Link>

        <Link
          to="/teacher/classes"
          className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-4 shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between gap-2 text-inherit no-underline"
        >
          <div className="flex items-center justify-between">
            <span className="font-label text-xs font-medium text-light-on-surface-variant">Active Classes</span>
            <Users size={18} className="text-light-tertiary" />
          </div>
          <div className="font-headline text-2xl font-bold text-light-on-surface tabular-nums">
            {classes.length} {classes.length === 1 ? 'Class' : 'Classes'}
          </div>
          <div className="font-body text-xs text-light-secondary tabular-nums">
            {enrolledStudentsCount} enrolled • {draftCount} drafts • {upcomingDeadlinesCount} due soon
          </div>
        </Link>
      </section>

      {/* Student Performance Overview Card */}
      <section className="card p-5 flex flex-col gap-4">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h2 className="font-headline text-lg font-bold text-light-on-surface m-0">
            Student Performance Summary
          </h2>
          <Link
            to="/teacher/results"
            className="font-label text-xs font-medium text-light-tertiary px-3 py-1 rounded-full bg-light-surface-container-low hover:underline"
          >
            {perf.submittedCount > 0 ? `${perf.submittedCount} Submissions • View Full Analytics` : 'View Analytics'}
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-center">
          {/* Clean Mastery Donut */}
          <div className="flex items-center gap-4">
            <svg
              viewBox="0 0 100 100"
              className="w-24 h-24 shrink-0"
              role="img"
              aria-label={
                perf.averagePercent !== null
                  ? `${perf.averagePercent}% Class Average Mastery`
                  : 'No quiz submissions recorded yet'
              }
            >
              <circle cx="50" cy="50" r="40" fill="none" stroke="#EAEFF9" strokeWidth="12" />
              {perf.averagePercent !== null && (
                <circle
                  cx="50"
                  cy="50"
                  r="40"
                  fill="none"
                  stroke="#006A61"
                  strokeWidth="12"
                  strokeDasharray={`${donutStroke} ${donutCircumference}`}
                  strokeLinecap="round"
                  transform="rotate(-90 50 50)"
                />
              )}
              <text
                x="50"
                y="55"
                textAnchor="middle"
                className="fill-light-on-surface font-headline text-lg font-bold"
              >
                {perf.averagePercent !== null ? `${perf.averagePercent}%` : '—'}
              </text>
            </svg>
            <div className="flex flex-col gap-0.5">
              <span className="font-title text-base font-semibold text-light-on-surface">
                {perf.averagePercent !== null ? 'Class Average' : 'Awaiting Submissions'}
              </span>
              <span className="font-body text-xs text-light-on-surface-variant">
                {classes[0]?.name ?? 'Create a class & publish a quiz to track scores'}
              </span>
            </div>
          </div>

          {/* Mastery Breakdown */}
          <div className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-2 text-light-on-surface">
                <span className="w-2.5 h-2.5 rounded-full bg-light-secondary" />
                Mastered (80%+)
              </span>
              <span className="font-label font-semibold text-light-on-surface tabular-nums">
                {perf.masteredPct}%
              </span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-2 text-light-on-surface">
                <span className="w-2.5 h-2.5 rounded-full bg-light-tertiary" />
                Developing (50–79%)
              </span>
              <span className="font-label font-semibold text-light-on-surface tabular-nums">
                {perf.developingPct}%
              </span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-2 text-light-on-surface">
                <span className="w-2.5 h-2.5 rounded-full bg-warning" />
                Needs Support (&lt;50%)
              </span>
              <span className="font-label font-semibold text-light-on-surface tabular-nums">
                {perf.supportPct}%
              </span>
            </div>
          </div>

          {/* Human-in-the-loop Insight Box */}
          <div className="p-4 rounded-xl bg-lavender-tint border border-light-outline-variant flex flex-col gap-2">
            <div className="flex items-center gap-1.5 text-on-lavender-tint">
              <Lightbulb size={16} />
              <span className="font-label text-xs font-semibold">Teacher-in-Control Insight</span>
            </div>
            <p className="font-body text-xs text-light-on-surface m-0 leading-relaxed">
              {perf.needsSupportStudents > 0
                ? `${perf.needsSupportStudents} student attempt(s) scored below 50%. Review Support-tier worksheets before your next session.`
                : draftCount > 0
                  ? `You have ${draftCount} draft resource(s) waiting for your approval before students can view them.`
                  : 'All AI-generated lesson packs and quizzes remain private drafts until you explicitly approve and publish them.'}
            </p>
            <Link
              to={perf.needsSupportStudents > 0 ? '/teacher/materials-library' : '/teacher/lesson-planner'}
              className="btn btn-sm btn-primary self-start mt-1"
            >
              {perf.needsSupportStudents > 0 ? 'Review Support Materials' : 'Open Lesson Planner'}
            </Link>
          </div>
        </div>
      </section>

      {/* Two-Column Lower Section: Upcoming Lessons & Pending Quizzes */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch">
        {/* Lesson Packs & Rollover Continuation */}
        <article className="card p-5 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="font-headline text-lg font-bold text-light-on-surface m-0">
              Lessons &amp; Continuation Rollovers
            </h2>
            <Link to="/teacher/lesson-planner" className="text-xs font-semibold text-light-tertiary hover:underline">
              View Planner
            </Link>
          </div>

          {packs.length === 0 ? (
            <p className="text-sm text-light-on-surface-variant m-0">
              No lesson packs yet. Launch AI Lesson Planner to create differentiated Support, Core, and Challenge resources.
            </p>
          ) : (
            <div className="flex flex-col gap-3">
              {packs.map((p) => {
                const planned = Math.max(1, p.planned_duration_minutes || 40);
                const completed = Math.min(planned, p.completed_duration_minutes || 0);
                const rolloverMins = Math.max(0, planned - completed);
                const pct = Math.round((completed / planned) * 100);

                return (
                  <div
                    key={p.id}
                    className="p-3.5 rounded-lg bg-light-surface-container-low border border-light-outline-variant flex flex-col gap-2"
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div>
                        <strong className="text-sm text-light-on-surface">{p.topic}</strong>
                        <div className="text-xs text-light-on-surface-variant">
                          {p.subject} • {completed} / {planned} min completed
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        {rolloverMins > 0 && completed > 0 ? (
                          <span className="badge badge-draft">{rolloverMins}m rollover</span>
                        ) : (
                          <StatusBadge status={p.status} />
                        )}
                      </div>
                    </div>

                    <div className="w-full h-2 rounded-full bg-light-surface-container-high overflow-hidden">
                      <div
                        className="h-full bg-light-secondary rounded-full transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>

                    <div className="flex items-center gap-2 pt-1">
                      <Link to={`/teacher/materials/${p.id}`} className="btn btn-sm">
                        Edit &amp; Approve
                      </Link>
                      <Link to={`/teacher/lessons/${p.id}/continue`} className="btn btn-sm">
                        Continue Session
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </article>

        {/* Pending Quizzes & Approvals */}
        <article className="card p-5 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="font-headline text-lg font-bold text-light-on-surface m-0">
              Quizzes &amp; Approvals
            </h2>
            <Link to="/teacher/quiz-studio" className="text-xs font-semibold text-light-tertiary hover:underline">
              Quiz Studio
            </Link>
          </div>

          {quizzes.length === 0 ? (
            <p className="text-sm text-light-on-surface-variant m-0">
              No quizzes created yet. Open Quiz Studio to generate Versions A, B, and C (10 questions each).
            </p>
          ) : (
            <div className="flex flex-col gap-3">
              {quizzes.map((q) => (
                <div
                  key={q.id}
                  className="p-3.5 rounded-lg bg-light-surface-container-low border border-light-outline-variant flex items-center justify-between gap-3 flex-wrap"
                >
                  <div>
                    <strong className="text-sm text-light-on-surface">{q.title}</strong>
                    <div className="text-xs text-light-on-surface-variant">
                      Difficulty: {q.difficulty} • Versions A/B/C
                      {q.due_at ? ` • Due ${new Date(q.due_at).toLocaleDateString()}` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={q.status} />
                    <Link to="/teacher/quiz-studio" className="btn btn-sm btn-primary">
                      Review <ArrowRight size={13} />
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </article>
      </section>

      {/* Active Classes */}
      <section className="card p-5 flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h2 className="font-headline text-lg font-bold text-light-on-surface m-0">Your Classes</h2>
          <Link to="/teacher/classes" className="btn btn-sm">
            <Users size={14} /> Manage Classes
          </Link>
        </div>
        {classes.length === 0 ? (
          <p className="text-sm text-light-on-surface-variant m-0">
            No classes yet. Create your first class to generate an 8-character student join code.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {classes.map((c) => (
              <Link
                key={c.id}
                to={`/teacher/classes/${c.id}`}
                className="p-3.5 rounded-lg border border-light-outline-variant hover:border-light-primary/60 hover:bg-light-surface-container-low transition-colors flex items-center justify-between gap-2 text-inherit no-underline"
              >
                <div>
                  <strong className="text-sm text-light-on-surface">{c.name}</strong>
                  <div className="text-xs text-light-on-surface-variant">
                    {c.subject} • {c.education_level}
                  </div>
                </div>
                <span className="badge badge-approved">Code: {c.join_code}</span>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
