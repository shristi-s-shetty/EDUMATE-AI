import React from 'react';
import { Link } from 'react-router-dom';

export const LandingPage: React.FC = () => {
  return (
    <div className="min-h-screen flex flex-col bg-light-surface text-light-on-surface font-body">
      <header className="h-16 bg-light-surface-container-lowest border-b border-light-outline-variant px-gutter-lg sticky top-0 z-20">
        <div className="max-w-6xl mx-auto h-full flex items-center justify-between gap-gutter-md">
          <div className="flex items-center gap-gutter-sm">
            <div className="w-9 h-9 rounded-md bg-sidebar-active flex items-center justify-center text-on-sidebar-active shrink-0">
              <span className="material-symbols-outlined text-headline-sm">school</span>
            </div>
            <span className="font-headline text-headline-sm text-light-on-surface">Edumate</span>
          </div>

          <nav aria-label="Primary" className="hidden md:flex items-center gap-gutter-lg">
            <a href="#features" className="font-label text-label-lg text-light-on-surface-variant hover:text-light-primary">
              Features
            </a>
            <a href="#differentiation" className="font-label text-label-lg text-light-on-surface-variant hover:text-light-primary">
              Differentiation
            </a>
            <a href="#institutions" className="font-label text-label-lg text-light-on-surface-variant hover:text-light-primary">
              Schools &amp; Colleges
            </a>
          </nav>

          <div className="flex items-center gap-gutter-sm">
            <Link
              to="/login"
              className="px-gutter-md py-gutter-xs rounded text-light-on-surface font-label text-label-lg hover:bg-light-surface-container-low"
            >
              Sign In
            </Link>
            <Link
              to="/login"
              className="inline-flex items-center gap-gutter-xs px-gutter-lg py-gutter-sm rounded bg-light-primary text-light-on-primary font-label text-label-lg shadow-sm hover:opacity-90 shrink-0"
            >
              Get Started
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">
        <section className="py-section px-gutter-lg">
          <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-center">
            <div className="lg:col-span-6 flex flex-col gap-gutter-lg">
              <span className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full bg-lavender-tint text-on-lavender-tint font-label text-label-md w-fit">
                <span className="material-symbols-outlined text-title-md">verified_user</span>
                Human-in-the-Loop AI for Educators
              </span>

              <h1 className="font-headline text-display-lg-mobile lg:text-display-lg text-light-on-surface">
                Your AI Teaching Assistant. Your Classroom. Your Control.
              </h1>

              <p className="font-body text-body-lg text-light-on-surface-variant max-w-prose">
                Plan mixed-ability lessons, generate Support, Core, and Challenge materials, and build A/B/C quizzes in minutes—while keeping every approval and publish decision in your hands.
              </p>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-gutter-sm">
                <Link
                  to="/login"
                  className="inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-sm rounded bg-light-primary text-light-on-primary font-label text-label-lg shadow-sm hover:opacity-90"
                >
                  <span className="material-symbols-outlined text-title-md">auto_awesome</span>
                  Start Free Teacher Workspace
                </Link>
                <Link
                  to="/login"
                  className="inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-sm rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-label text-label-lg hover:bg-light-surface-container-low"
                >
                  Join with Class Code
                </Link>
              </div>
            </div>

            <div
              id="differentiation"
              className="lg:col-span-6 bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-gutter-lg shadow-md flex flex-col gap-gutter-md"
            >
              <div className="flex items-center justify-between pb-gutter-sm border-b border-light-outline-variant">
                <div className="flex items-center gap-gutter-sm">
                  <span className="w-3 h-3 rounded-full bg-light-primary" />
                  <span className="font-title text-title-md text-light-on-surface">Lesson &amp; Quiz Approval Flow</span>
                </div>
                <span className="px-gutter-sm py-gutter-xs rounded-full bg-success-container text-on-success-container font-label text-label-md">
                  Teacher Approved
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-sm">
                <div className="p-gutter-md rounded-md bg-teal-tint border border-light-outline-variant flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-on-teal-tint">Support Tier</span>
                  <p className="font-body text-body-sm text-light-on-surface-variant">Guided visual models &amp; hints</p>
                </div>
                <div className="p-gutter-md rounded-md bg-blue-tint border border-light-outline-variant flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-on-blue-tint">Core Tier</span>
                  <p className="font-body text-body-sm text-light-on-surface-variant">Grade-level standard practice</p>
                </div>
                <div className="p-gutter-md rounded-md bg-lavender-tint border border-light-outline-variant flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-on-lavender-tint">Challenge Tier</span>
                  <p className="font-body text-body-sm text-light-on-surface-variant">Multi-step extension problems</p>
                </div>
              </div>

              <div className="p-gutter-md rounded-md bg-light-surface-container-low border border-light-outline-variant flex items-center justify-between gap-gutter-sm">
                <div className="flex flex-col">
                  <span className="font-label text-label-lg text-light-on-surface">10-Question Quiz • Versions A / B / C</span>
                  <span className="font-body text-body-sm text-light-on-surface-variant">Ready for teacher review &amp; PDF export</span>
                </div>
                <span className="material-symbols-outlined text-light-primary">check_circle</span>
              </div>
            </div>
          </div>
        </section>

        <section id="features" className="py-section px-gutter-lg bg-light-surface-container-low border-t border-light-outline-variant">
          <div className="max-w-6xl mx-auto flex flex-col gap-gutter-lg">
            <div className="flex flex-col gap-gutter-xs max-w-2xl" id="institutions">
              <h2 className="font-headline text-headline-lg text-light-on-surface">Built for Mixed-Ability Classrooms</h2>
              <p className="font-body text-body-md text-light-on-surface-variant">
                From middle school math to university seminars, Edumate adapts to your curriculum and pacing.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-lg">
              <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg shadow-sm flex flex-col gap-gutter-sm">
                <div className="w-10 h-10 rounded-md bg-lavender-tint text-on-lavender-tint flex items-center justify-center">
                  <span className="material-symbols-outlined">schedule</span>
                </div>
                <h3 className="font-title text-title-md text-light-on-surface">Smart Pacing Rollover</h3>
                <p className="font-body text-body-md text-light-on-surface-variant">
                  Track completed vs. unfinished lesson minutes and carry remaining concepts into tomorrow&apos;s plan.
                </p>
              </article>

              <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg shadow-sm flex flex-col gap-gutter-sm">
                <div className="w-10 h-10 rounded-md bg-teal-tint text-on-teal-tint flex items-center justify-center">
                  <span className="material-symbols-outlined">quiz</span>
                </div>
                <h3 className="font-title text-title-md text-light-on-surface">Parallel A/B/C Quizzes</h3>
                <p className="font-body text-body-md text-light-on-surface-variant">
                  Generate three equivalent 10-question quiz versions with Beginner, Intermediate, Advanced, or Mixed difficulty.
                </p>
              </article>

              <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg shadow-sm flex flex-col gap-gutter-sm">
                <div className="w-10 h-10 rounded-md bg-blue-tint text-on-blue-tint flex items-center justify-center">
                  <span className="material-symbols-outlined">picture_as_pdf</span>
                </div>
                <h3 className="font-title text-title-md text-light-on-surface">One-Click PDF Export</h3>
                <p className="font-body text-body-md text-light-on-surface-variant">
                  Preview and export clean, print-ready worksheets, lesson plans, and answer keys for offline classrooms.
                </p>
              </article>
            </div>
          </div>
        </section>
      </main>

      <footer className="bg-sidebar text-on-sidebar py-gutter-lg px-gutter-lg">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-gutter-md">
          <span className="font-body text-body-sm text-sidebar-muted">© 2026 Edumate Education Technologies.</span>
          <span className="font-label text-label-md text-on-sidebar">Your AI Teaching Assistant. Your Classroom. Your Control.</span>
        </div>
      </footer>
    </div>
  );
};
