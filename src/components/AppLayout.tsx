import React, { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../app/AuthContext';
import { NotificationsMenu } from './NotificationsMenu';
import { AIAssistantDrawer } from './AIAssistantDrawer';

export const AppLayout: React.FC = () => {
  const { profile, isDemoMode, signOut } = useAuth();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const isTeacher = profile?.role === 'teacher';

  const handleSignOut = async () => {
    await signOut();
    navigate('/login');
  };

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-gutter-sm px-gutter-md py-gutter-sm rounded font-label text-label-lg transition-colors duration-150 ${
      isActive
        ? 'bg-sidebar-active text-on-sidebar-active'
        : 'text-sidebar-muted hover:text-on-sidebar hover:bg-light-inverse-surface'
    }`;

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-light-surface text-light-on-surface">
      {/* Persistent Left Navy Sidebar */}
      <aside
        className={`${
          mobileMenuOpen ? 'fixed inset-y-0 left-0 z-40 flex w-64' : 'hidden'
        } lg:flex lg:flex-col lg:w-60 shrink-0 bg-sidebar text-on-sidebar p-gutter-md justify-between`}
      >
        <div className="flex flex-col gap-gutter-lg">
          <div className="flex items-center justify-between px-gutter-sm pt-gutter-xs">
            <div className="flex items-center gap-gutter-sm">
              <div className="w-9 h-9 rounded-md bg-sidebar-active flex items-center justify-center text-on-sidebar-active shrink-0">
                <span className="material-symbols-outlined text-headline-sm">school</span>
              </div>
              <div className="flex flex-col">
                <span className="font-headline text-headline-sm text-on-sidebar leading-none">Edumate</span>
                <span className="font-label text-label-sm text-sidebar-muted">
                  {isTeacher ? 'Teacher Studio' : 'Student Portal'}
                </span>
              </div>
            </div>
            <button
              type="button"
              className="lg:hidden text-sidebar-muted hover:text-on-sidebar"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Close navigation"
            >
              <span className="material-symbols-outlined">close</span>
            </button>
          </div>

          <nav aria-label="Main Navigation" className="flex flex-col gap-gutter-xs">
            {isTeacher ? (
              <>
                <NavLink to="/teacher" end className={navLinkClass} onClick={() => setMobileMenuOpen(false)}>
                  <span className="material-symbols-outlined text-title-md">dashboard</span>
                  <span>Overview</span>
                </NavLink>
                <NavLink to="/teacher/classes" className={navLinkClass} onClick={() => setMobileMenuOpen(false)}>
                  <span className="material-symbols-outlined text-title-md">groups</span>
                  <span>My Classes</span>
                </NavLink>
                <NavLink to="/teacher/lesson-planner" className={navLinkClass} onClick={() => setMobileMenuOpen(false)}>
                  <span className="material-symbols-outlined text-title-md">auto_awesome</span>
                  <span>AI Lesson Planner</span>
                </NavLink>
                <NavLink to="/teacher/materials-library" className={navLinkClass} onClick={() => setMobileMenuOpen(false)}>
                  <span className="material-symbols-outlined text-title-md">folder_open</span>
                  <span>Materials Library</span>
                </NavLink>
                <NavLink to="/teacher/question-bank" className={navLinkClass} onClick={() => setMobileMenuOpen(false)}>
                  <span className="material-symbols-outlined text-title-md">library_books</span>
                  <span>Question Bank</span>
                </NavLink>
                <NavLink to="/teacher/quiz-studio" className={navLinkClass} onClick={() => setMobileMenuOpen(false)}>
                  <span className="material-symbols-outlined text-title-md">quiz</span>
                  <span>Quiz Studio</span>
                </NavLink>
                <NavLink to="/teacher/results" className={navLinkClass} onClick={() => setMobileMenuOpen(false)}>
                  <span className="material-symbols-outlined text-title-md">analytics</span>
                  <span>Performance</span>
                </NavLink>
                <NavLink to="/teacher/calendar" className={navLinkClass} onClick={() => setMobileMenuOpen(false)}>
                  <span className="material-symbols-outlined text-title-md">calendar_today</span>
                  <span>Calendar</span>
                </NavLink>
                <NavLink to="/teacher/settings" className={navLinkClass} onClick={() => setMobileMenuOpen(false)}>
                  <span className="material-symbols-outlined text-title-md">settings</span>
                  <span>Settings</span>
                </NavLink>
              </>
            ) : (
              <>
                <NavLink to="/student" end className={navLinkClass} onClick={() => setMobileMenuOpen(false)}>
                  <span className="material-symbols-outlined text-title-md">home</span>
                  <span>Overview</span>
                </NavLink>
                <NavLink to="/student/join" className={navLinkClass} onClick={() => setMobileMenuOpen(false)}>
                  <span className="material-symbols-outlined text-title-md">class</span>
                  <span>Join Class</span>
                </NavLink>
                <NavLink to="/student/materials" className={navLinkClass} onClick={() => setMobileMenuOpen(false)}>
                  <span className="material-symbols-outlined text-title-md">menu_book</span>
                  <span>Study Materials</span>
                </NavLink>
                <NavLink to="/student/results" className={navLinkClass} onClick={() => setMobileMenuOpen(false)}>
                  <span className="material-symbols-outlined text-title-md">insights</span>
                  <span>My Progress</span>
                </NavLink>
                <NavLink to="/student/notifications" className={navLinkClass} onClick={() => setMobileMenuOpen(false)}>
                  <span className="material-symbols-outlined text-title-md">notifications</span>
                  <span>Notifications</span>
                </NavLink>
              </>
            )}
          </nav>
        </div>

        <div className="flex flex-col gap-gutter-sm">
          <div className="p-gutter-md rounded-md bg-light-surface-container-highest/10 border border-sidebar-muted/20 flex flex-col gap-gutter-xs">
            <div className="flex items-center gap-gutter-xs text-on-sidebar">
              <span className="material-symbols-outlined text-title-md">verified_user</span>
              <span className="font-label text-label-md">
                {isTeacher ? 'Teacher Approval First' : 'Approved Resources Only'}
              </span>
            </div>
            <p className="font-body text-body-sm text-sidebar-muted">
              {isTeacher
                ? 'AI drafts wait for your approval before students see them.'
                : 'You only see materials and quizzes approved by your teacher.'}
            </p>
          </div>

          <button
            type="button"
            onClick={handleSignOut}
            className="flex items-center justify-center gap-gutter-xs px-gutter-md py-gutter-sm rounded border border-sidebar-muted/30 text-sidebar-muted hover:text-on-sidebar hover:bg-light-inverse-surface font-label text-label-md"
          >
            <span className="material-symbols-outlined text-title-md">logout</span>
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Sticky Top Utility Bar */}
        <header className="h-16 bg-light-surface-container-lowest border-b border-light-outline-variant px-gutter-lg flex items-center justify-between gap-gutter-md sticky top-0 z-20">
          <div className="flex items-center gap-gutter-md flex-1 max-w-md">
            <button
              type="button"
              aria-label="Open menu"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-gutter-xs rounded text-light-on-surface-variant hover:bg-light-surface-container-low"
            >
              <span className="material-symbols-outlined">menu</span>
            </button>
            <div className="relative flex items-center w-full">
              <span className="material-symbols-outlined absolute left-3 text-light-outline text-title-md" aria-hidden="true">
                search
              </span>
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search classes, lesson plans, or quizzes..."
                className="w-full rounded-full border border-light-outline-variant bg-light-surface-container-low pl-10 pr-gutter-md py-gutter-xs font-body text-body-md text-light-on-surface placeholder:text-light-outline focus:border-light-primary focus:ring-1 focus:ring-light-primary"
              />
            </div>
          </div>

          <div className="flex items-center gap-gutter-md">
            <button
              type="button"
              onClick={() => setAiOpen((o) => !o)}
              className={`inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded font-label text-label-md border ${
                aiOpen
                  ? 'bg-light-primary text-light-on-primary border-light-primary'
                  : 'bg-lavender-tint text-on-lavender-tint border-light-surface-variant hover:opacity-90'
              }`}
            >
              <span className="material-symbols-outlined text-title-md">smart_toy</span>
              <span className="hidden sm:inline">{isTeacher ? 'AI Assistant' : 'Study AI'}</span>
            </button>

            <NotificationsMenu />

            <div className="flex items-center gap-gutter-sm pl-gutter-sm border-l border-light-outline-variant">
              <div className="w-9 h-9 rounded-full bg-lavender-tint text-on-lavender-tint flex items-center justify-center font-label text-label-lg border border-light-outline-variant">
                {(profile?.display_name || 'U').slice(0, 1).toUpperCase()}
              </div>
              <div className="hidden sm:flex flex-col">
                <span className="font-label text-label-lg text-light-on-surface leading-tight">
                  {profile?.display_name}
                </span>
                <span className="font-label text-label-sm text-light-on-surface-variant capitalize">
                  {profile?.role}
                </span>
              </div>
            </div>
          </div>
        </header>

        {isDemoMode && (
          <div className="mx-gutter-lg mt-gutter-md px-gutter-md py-gutter-sm rounded-md bg-warning-container border border-warning/30 text-on-warning-container font-body text-body-sm">
            <strong>Sample Demo Mode:</strong> Viewing sample workspace data (not persisted to live Supabase). Connect <code>.env.local</code> for live database storage.
          </div>
        )}

        <main className="flex-1 p-gutter-lg max-w-6xl w-full mx-auto flex flex-col gap-gutter-lg">
          <Outlet context={{ searchQuery }} />
        </main>
      </div>

      <AIAssistantDrawer open={aiOpen} onClose={() => setAiOpen(false)} />
    </div>
  );
};
