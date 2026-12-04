import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './AuthContext';
import { AppLayout } from '../components/AppLayout';
import { LandingPage } from '../features/public/LandingPage';
import { LoginPage } from '../features/auth/LoginPage';
import { ResetPasswordPage } from '../features/auth/ResetPasswordPage';
import { TeacherDashboardPage } from '../features/teacher/TeacherDashboardPage';
import { TeacherClassesPage } from '../features/teacher/TeacherClassesPage';
import { TeacherClassDetailPage } from '../features/teacher/TeacherClassDetailPage';
import { LessonPlannerPage } from '../features/teacher/LessonPlannerPage';
import { LessonPackEditorPage } from '../features/teacher/LessonPackEditorPage';
import { LessonContinuationPage } from '../features/teacher/LessonContinuationPage';
import { MaterialsLibraryPage } from '../features/teacher/MaterialsLibraryPage';
import { QuestionBankPage } from '../features/teacher/QuestionBankPage';
import { QuizStudioPage } from '../features/teacher/QuizStudioPage';
import { TeacherResultsPage } from '../features/teacher/TeacherResultsPage';
import { TeacherCalendarPage } from '../features/teacher/TeacherCalendarPage';
import { TeacherSettingsPage } from '../features/teacher/TeacherSettingsPage';
import { StudentDashboardPage } from '../features/student/StudentDashboardPage';
import { JoinClassPage } from '../features/student/JoinClassPage';
import { StudentClassPage } from '../features/student/StudentClassPage';
import { StudentMaterialsPage } from '../features/student/StudentMaterialsPage';
import { StudentQuizAttemptPage } from '../features/student/StudentQuizAttemptPage';
import { StudentResultsPage } from '../features/student/StudentResultsPage';
import { StudentNotificationsPage } from '../features/student/StudentNotificationsPage';
import type { UserRole } from '../types/database';

const RoleRedirect: React.FC = () => {
  const { loading, profile } = useAuth();
  if (loading) return <div className="p-gutter-xl">Loading Edumate...</div>;
  if (!profile) return <Navigate to="/login" replace />;
  return <Navigate to={profile.role === 'teacher' ? '/teacher' : '/student'} replace />;
};

const RequireRole: React.FC<{ role: UserRole; children: React.ReactNode }> = ({ role, children }) => {
  const { loading, profile } = useAuth();
  if (loading) return <div className="p-gutter-xl">Checking session...</div>;
  if (!profile) return <Navigate to="/login" replace />;
  if (profile.role !== role) {
    return <Navigate to={profile.role === 'teacher' ? '/teacher' : '/student'} replace />;
  }
  return <>{children}</>;
};

export const App: React.FC = () => {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/dashboard" element={<RoleRedirect />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />

          <Route
            path="/teacher"
            element={
              <RequireRole role="teacher">
                <AppLayout />
              </RequireRole>
            }
          >
            <Route index element={<TeacherDashboardPage />} />
            <Route path="classes" element={<TeacherClassesPage />} />
            <Route path="classes/:classId" element={<TeacherClassDetailPage />} />
            <Route path="lesson-planner" element={<LessonPlannerPage />} />
            <Route path="materials-library" element={<MaterialsLibraryPage />} />
            <Route path="materials/:id" element={<LessonPackEditorPage />} />
            <Route path="lessons/:id/continue" element={<LessonContinuationPage />} />
            <Route path="question-bank" element={<QuestionBankPage />} />
            <Route path="quiz-studio" element={<QuizStudioPage />} />
            <Route path="results" element={<TeacherResultsPage />} />
            <Route path="calendar" element={<TeacherCalendarPage />} />
            <Route path="settings" element={<TeacherSettingsPage />} />
          </Route>

          {/* Focused Assessment Shell (No Root Sidebar) */}
          <Route
            path="/student/quizzes/:assignmentId"
            element={
              <RequireRole role="student">
                <StudentQuizAttemptPage />
              </RequireRole>
            }
          />

          <Route
            path="/student"
            element={
              <RequireRole role="student">
                <AppLayout />
              </RequireRole>
            }
          >
            <Route index element={<StudentDashboardPage />} />
            <Route path="join" element={<JoinClassPage />} />
            <Route path="classes/:classId" element={<StudentClassPage />} />
            <Route path="materials" element={<StudentMaterialsPage />} />
            <Route path="results" element={<StudentResultsPage />} />
            <Route path="notifications" element={<StudentNotificationsPage />} />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
};

export default App;
