// ============================================================================
// Edumate AI — TypeScript Database Types
// Compatible with @supabase/supabase-js v2.49+ (GenericSchema with Relationships)
// ============================================================================

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type UserRole = 'teacher' | 'student';
export type ClassMemberStatus = 'active' | 'removed';
export type PublishStatus = 'draft' | 'approved' | 'published' | 'archived';
export type ContinuationStatus = 'draft' | 'approved' | 'published';
export type AnnouncementStatus = 'draft' | 'published' | 'archived';
export type DifferentiationTier = 'support' | 'core' | 'challenge';
export type MaterialTier = 'all' | 'support' | 'core' | 'challenge';
export type MaterialType = 'worksheet' | 'pdf' | 'slides' | 'notes' | 'handout' | 'other';
export type QuizDifficulty = 'beginner' | 'intermediate' | 'advanced' | 'mixed';
export type QuestionDifficulty = 'beginner' | 'intermediate' | 'advanced';
export type QuestionType = 'mcq' | 'true_false';
export type QuizFormCode = 'A' | 'B' | 'C';
export type QuizAttemptStatus = 'in_progress' | 'submitted' | 'graded';
export type AttendanceStatus = 'present' | 'absent' | 'late' | 'excused';
export type VisibilityEventType = 'visibility_hidden' | 'window_blur' | 'fullscreen_exit';
export type AiContextType = 'general' | 'lesson_planner' | 'research' | 'study_help' | 'quiz_prep';

export interface SanitizedQuizQuestion {
  id: string;
  type: QuestionType;
  prompt: string;
  options: string[];
  learning_goal_ref?: number;
}

export interface QuizQuestionWithKey extends SanitizedQuizQuestion {
  correct_option?: number | boolean | string;
  correct_answer?: Json;
  explanation?: string;
}

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          display_name: string;
          role: UserRole;
          avatar_url: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          display_name: string;
          role?: UserRole;
          avatar_url?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          display_name?: string;
          avatar_url?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      classes: {
        Row: {
          id: string;
          teacher_id: string;
          name: string;
          subject: string;
          education_level: string;
          description: string | null;
          join_code: string;
          is_active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          teacher_id: string;
          name: string;
          subject: string;
          education_level: string;
          description?: string | null;
          join_code: string;
          is_active?: boolean;
        };
        Update: {
          name?: string;
          subject?: string;
          education_level?: string;
          description?: string | null;
          join_code?: string;
          is_active?: boolean;
        };
        Relationships: [];
      };
      class_members: {
        Row: {
          id: string;
          class_id: string;
          student_id: string;
          status: ClassMemberStatus;
          joined_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          class_id: string;
          student_id: string;
          status?: ClassMemberStatus;
          joined_at?: string;
        };
        Update: {
          status?: ClassMemberStatus;
        };
        Relationships: [];
      };
      lesson_packs: {
        Row: {
          id: string;
          class_id: string;
          teacher_id: string;
          subject: string;
          topic: string;
          learning_goals: string[];
          education_level: string;
          ability_context: string;
          planned_duration_minutes: number;
          completed_duration_minutes: number;
          lesson_plan: Json;
          status: PublishStatus;
          version: number;
          approved_by: string | null;
          approved_at: string | null;
          published_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          class_id: string;
          teacher_id: string;
          subject: string;
          topic: string;
          learning_goals: string[];
          education_level: string;
          ability_context: string;
          planned_duration_minutes: number;
          completed_duration_minutes?: number;
          lesson_plan?: Json;
          status?: PublishStatus;
        };
        Update: {
          subject?: string;
          topic?: string;
          learning_goals?: string[];
          education_level?: string;
          ability_context?: string;
          planned_duration_minutes?: number;
          completed_duration_minutes?: number;
          lesson_plan?: Json;
          status?: PublishStatus;
        };
        Relationships: [];
      };
      lesson_sections: {
        Row: {
          id: string;
          lesson_pack_id: string;
          title: string;
          description: string | null;
          sequence_no: number;
          planned_minutes: number;
          is_completed: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          lesson_pack_id: string;
          title: string;
          description?: string | null;
          sequence_no: number;
          planned_minutes: number;
          is_completed?: boolean;
        };
        Update: {
          title?: string;
          description?: string | null;
          sequence_no?: number;
          planned_minutes?: number;
          is_completed?: boolean;
        };
        Relationships: [];
      };
      differentiated_activities: {
        Row: {
          id: string;
          lesson_pack_id: string;
          tier: DifferentiationTier;
          learning_goal_refs: Json;
          content: Json;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          lesson_pack_id: string;
          tier: DifferentiationTier;
          learning_goal_refs?: Json;
          content: Json;
        };
        Update: {
          learning_goal_refs?: Json;
          content?: Json;
        };
        Relationships: [];
      };
      lesson_sessions: {
        Row: {
          id: string;
          lesson_pack_id: string;
          teacher_id: string;
          session_date: string;
          remaining_minutes: number;
          notes: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          lesson_pack_id: string;
          teacher_id: string;
          session_date: string;
          remaining_minutes: number;
          notes?: string | null;
        };
        Update: {
          session_date?: string;
          remaining_minutes?: number;
          notes?: string | null;
        };
        Relationships: [];
      };
      lesson_session_sections: {
        Row: {
          id: string;
          lesson_session_id: string;
          lesson_section_id: string;
          completion_status: 'completed' | 'unfinished';
        };
        Insert: {
          id?: string;
          lesson_session_id: string;
          lesson_section_id: string;
          completion_status: 'completed' | 'unfinished';
        };
        Update: {
          completion_status?: 'completed' | 'unfinished';
        };
        Relationships: [];
      };
      continuation_plans: {
        Row: {
          id: string;
          lesson_pack_id: string;
          teacher_id: string;
          source_session_id: string;
          next_session_date: string;
          available_minutes: number;
          schedule: Json;
          status: ContinuationStatus;
          approved_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          lesson_pack_id: string;
          teacher_id: string;
          source_session_id: string;
          next_session_date: string;
          available_minutes: number;
          schedule?: Json;
          status?: ContinuationStatus;
        };
        Update: {
          next_session_date?: string;
          available_minutes?: number;
          schedule?: Json;
          status?: ContinuationStatus;
          approved_at?: string | null;
        };
        Relationships: [];
      };
      materials: {
        Row: {
          id: string;
          class_id: string;
          lesson_pack_id: string | null;
          teacher_id: string;
          title: string;
          description: string | null;
          material_type: MaterialType;
          tier: MaterialTier;
          storage_bucket: 'learning-materials' | 'worksheets-pdfs' | 'teacher-resources' | null;
          storage_path: string | null;
          mime_type: string | null;
          file_size_bytes: number | null;
          content_text: string | null;
          status: PublishStatus;
          approved_by: string | null;
          approved_at: string | null;
          published_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          class_id: string;
          lesson_pack_id?: string | null;
          teacher_id: string;
          title: string;
          description?: string | null;
          material_type?: MaterialType;
          tier?: MaterialTier;
          storage_bucket?: 'learning-materials' | 'worksheets-pdfs' | 'teacher-resources' | null;
          storage_path?: string | null;
          mime_type?: string | null;
          file_size_bytes?: number | null;
          content_text?: string | null;
          status?: PublishStatus;
        };
        Update: {
          title?: string;
          description?: string | null;
          material_type?: MaterialType;
          tier?: MaterialTier;
          storage_bucket?: 'learning-materials' | 'worksheets-pdfs' | 'teacher-resources' | null;
          storage_path?: string | null;
          mime_type?: string | null;
          file_size_bytes?: number | null;
          content_text?: string | null;
          status?: PublishStatus;
        };
        Relationships: [];
      };
      question_bank: {
        Row: {
          id: string;
          teacher_id: string;
          subject: string;
          topic: string;
          learning_goal: string;
          difficulty: QuestionDifficulty;
          question_type: QuestionType;
          prompt: string;
          options: Json;
          correct_answer: Json;
          explanation: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          teacher_id: string;
          subject: string;
          topic: string;
          learning_goal: string;
          difficulty: QuestionDifficulty;
          question_type: QuestionType;
          prompt: string;
          options?: Json;
          correct_answer: Json;
          explanation?: string | null;
        };
        Update: {
          subject?: string;
          topic?: string;
          learning_goal?: string;
          difficulty?: QuestionDifficulty;
          question_type?: QuestionType;
          prompt?: string;
          options?: Json;
          correct_answer?: Json;
          explanation?: string | null;
        };
        Relationships: [];
      };
      quizzes: {
        Row: {
          id: string;
          class_id: string;
          teacher_id: string;
          title: string;
          topic: string;
          learning_goals: string[];
          difficulty: QuizDifficulty;
          status: PublishStatus;
          opens_at: string | null;
          due_at: string | null;
          time_limit_minutes: number | null;
          show_results_after_submission: boolean;
          approved_by: string | null;
          approved_at: string | null;
          published_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          class_id: string;
          teacher_id: string;
          title: string;
          topic: string;
          learning_goals?: string[];
          difficulty: QuizDifficulty;
          status?: PublishStatus;
          opens_at?: string | null;
          due_at?: string | null;
          time_limit_minutes?: number | null;
          show_results_after_submission?: boolean;
        };
        Update: {
          title?: string;
          topic?: string;
          learning_goals?: string[];
          difficulty?: QuizDifficulty;
          status?: PublishStatus;
          opens_at?: string | null;
          due_at?: string | null;
          time_limit_minutes?: number | null;
          show_results_after_submission?: boolean;
        };
        Relationships: [];
      };
      quiz_forms: {
        Row: {
          id: string;
          quiz_id: string;
          form_code: QuizFormCode;
          questions: QuizQuestionWithKey[];
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          quiz_id: string;
          form_code: QuizFormCode;
          questions: QuizQuestionWithKey[];
        };
        Update: {
          form_code?: QuizFormCode;
          questions?: QuizQuestionWithKey[];
        };
        Relationships: [];
      };
      quiz_assignments: {
        Row: {
          id: string;
          quiz_id: string;
          class_id: string;
          form_assignment_mode: 'same_form' | 'rotating_forms';
          selected_form_code: QuizFormCode | null;
          is_open: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          quiz_id: string;
          class_id: string;
          form_assignment_mode?: 'same_form' | 'rotating_forms';
          selected_form_code?: QuizFormCode | null;
          is_open?: boolean;
        };
        Update: {
          form_assignment_mode?: 'same_form' | 'rotating_forms';
          selected_form_code?: QuizFormCode | null;
          is_open?: boolean;
        };
        Relationships: [];
      };
      quiz_attempts: {
        Row: {
          id: string;
          quiz_assignment_id: string;
          quiz_form_id: string;
          student_id: string;
          started_at: string;
          submitted_at: string | null;
          score: number | null;
          max_score: number | null;
          status: QuizAttemptStatus;
          visibility_warning_count: number;
          updated_at: string;
        };
        Insert: {
          id?: string;
          quiz_assignment_id: string;
          quiz_form_id: string;
          student_id: string;
          status?: QuizAttemptStatus;
        };
        Update: {
          status?: QuizAttemptStatus;
          visibility_warning_count?: number;
        };
        Relationships: [];
      };
      quiz_answers: {
        Row: {
          id: string;
          attempt_id: string;
          question_id: string;
          answer: Json;
          is_correct: boolean | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          attempt_id: string;
          question_id: string;
          answer: Json;
        };
        Update: {
          answer?: Json;
        };
        Relationships: [];
      };
      quiz_visibility_events: {
        Row: {
          id: string;
          attempt_id: string;
          student_id: string;
          event_type: VisibilityEventType;
          occurred_at: string;
        };
        Insert: {
          id?: string;
          attempt_id: string;
          student_id: string;
          event_type: VisibilityEventType;
        };
        Update: {
          event_type?: VisibilityEventType;
        };
        Relationships: [];
      };
      assignments: {
        Row: {
          id: string;
          class_id: string;
          teacher_id: string;
          title: string;
          instructions: string;
          due_at: string;
          status: 'draft' | 'published' | 'archived';
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          class_id: string;
          teacher_id: string;
          title: string;
          instructions: string;
          due_at: string;
          status?: 'draft' | 'published' | 'archived';
        };
        Update: {
          title?: string;
          instructions?: string;
          due_at?: string;
          status?: 'draft' | 'published' | 'archived';
        };
        Relationships: [];
      };
      announcements: {
        Row: {
          id: string;
          class_id: string;
          teacher_id: string;
          title: string;
          body: string;
          is_pinned: boolean;
          status: AnnouncementStatus;
          published_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          class_id: string;
          teacher_id: string;
          title: string;
          body: string;
          is_pinned?: boolean;
          status?: AnnouncementStatus;
        };
        Update: {
          title?: string;
          body?: string;
          is_pinned?: boolean;
          status?: AnnouncementStatus;
        };
        Relationships: [];
      };
      attendance_records: {
        Row: {
          id: string;
          class_id: string;
          student_id: string;
          teacher_id: string;
          lesson_session_id: string | null;
          attendance_date: string;
          status: AttendanceStatus;
          notes: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          class_id: string;
          student_id: string;
          teacher_id: string;
          lesson_session_id?: string | null;
          attendance_date: string;
          status: AttendanceStatus;
          notes?: string | null;
        };
        Update: {
          status?: AttendanceStatus;
          notes?: string | null;
          lesson_session_id?: string | null;
        };
        Relationships: [];
      };
      notifications: {
        Row: {
          id: string;
          user_id: string;
          related_type: 'quiz' | 'assignment' | 'lesson_pack' | 'class' | 'system';
          related_id: string | null;
          reminder_offset_hours: 72 | 48 | null;
          title: string | null;
          message: string | null;
          scheduled_for: string;
          sent_at: string | null;
          read_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          related_type: 'quiz' | 'assignment' | 'lesson_pack' | 'class' | 'system';
          related_id?: string | null;
          reminder_offset_hours?: 72 | 48 | null;
          title?: string | null;
          message?: string | null;
          scheduled_for?: string;
        };
        Update: {
          read_at?: string | null;
        };
        Relationships: [];
      };
      ai_conversations: {
        Row: {
          id: string;
          user_id: string;
          user_role: UserRole;
          class_id: string | null;
          lesson_pack_id: string | null;
          context_type: AiContextType;
          title: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          user_role: UserRole;
          class_id?: string | null;
          lesson_pack_id?: string | null;
          context_type?: AiContextType;
          title?: string;
        };
        Update: {
          title?: string;
          class_id?: string | null;
          lesson_pack_id?: string | null;
          context_type?: AiContextType;
        };
        Relationships: [];
      };
      ai_messages: {
        Row: {
          id: string;
          conversation_id: string;
          user_id: string;
          sender_role: 'user' | 'assistant' | 'system';
          content: string;
          sources: Json;
          metadata: Json;
          created_at: string;
        };
        Insert: {
          id?: string;
          conversation_id: string;
          user_id: string;
          sender_role: 'user' | 'assistant' | 'system';
          content: string;
          sources?: Json;
          metadata?: Json;
        };
        Update: {
          content?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      teacher_quiz_performance: {
        Row: {
          quiz_id: string;
          class_id: string;
          teacher_id: string;
          title: string;
          difficulty: QuizDifficulty;
          status: PublishStatus;
          due_at: string | null;
          total_attempts: number;
          submitted_count: number;
          avg_score: number | null;
          min_score: number | null;
          max_score: number | null;
        };
        Relationships: [];
      };
    };
    Functions: {
      preview_class_by_code: {
        Args: { p_join_code: string };
        Returns: {
          id: string;
          name: string;
          subject: string;
          education_level: string;
          description: string | null;
          teacher_display_name: string;
        }[];
      };
      join_class_by_code: {
        Args: { p_join_code: string };
        Returns: string;
      };
      redeem_teacher_invite: {
        Args: { p_invite_code: string };
        Returns: boolean;
      };
      start_quiz_attempt: {
        Args: { p_quiz_assignment_id: string };
        Returns: Database['public']['Tables']['quiz_attempts']['Row'];
      };
      get_student_quiz_questions: {
        Args: { p_attempt_id: string };
        Returns: SanitizedQuizQuestion[];
      };
      record_visibility_warning: {
        Args: { p_attempt_id: string; p_event_type?: VisibilityEventType };
        Returns: number;
      };
      submit_quiz_attempt: {
        Args: { p_attempt_id: string };
        Returns: Database['public']['Tables']['quiz_attempts']['Row'];
      };
      get_quiz_attempt_review: {
        Args: { p_attempt_id: string };
        Returns: Json;
      };
      create_continuation_plan_from_session: {
        Args: {
          p_session_id: string;
          p_next_session_date: string;
          p_available_minutes: number;
        };
        Returns: Database['public']['Tables']['continuation_plans']['Row'];
      };
      mark_notification_read: {
        Args: { p_notification_id: string };
        Returns: boolean;
      };
      mark_all_notifications_read: {
        Args: Record<string, never>;
        Returns: number;
      };
    };
  };
}
