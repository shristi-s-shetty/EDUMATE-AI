# Edumate AI — Database Schema

## 1. Database conventions

- Database: Supabase PostgreSQL.
- Primary keys: UUID.
- Timestamps: `timestamptz` stored in UTC.
- Flexible AI content: JSONB after server-side schema validation.
- Foreign keys: use `on delete cascade` only where child data should truly disappear with its parent; otherwise prefer restricted deletion or archival.
- Enable Row Level Security (RLS) on all tables with user, class or student data.

This is a build-oriented schema. Optional tables can be deferred if the MVP schedule is tight.

## 2. Tables

### `profiles`
One row per authenticated user.

| Field | Type | Rules |
|---|---|---|
| `id` | uuid | PK; references `auth.users(id)` |
| `display_name` | text | required |
| `role` | text | `teacher` or `student` |
| `created_at` | timestamptz | default now() |
| `updated_at` | timestamptz | default now() |

### `classes`
A teacher-owned class.

| Field | Type | Rules |
|---|---|---|
| `id` | uuid | PK |
| `teacher_id` | uuid | FK → profiles.id |
| `name` | text | required |
| `subject` | text | required |
| `education_level` | text | required |
| `description` | text | nullable |
| `join_code` | text | unique, non-guessable |
| `is_active` | boolean | default true |
| `created_at` | timestamptz | default now() |

### `class_members`
Membership joining students to classes.

| Field | Type | Rules |
|---|---|---|
| `id` | uuid | PK |
| `class_id` | uuid | FK → classes.id |
| `student_id` | uuid | FK → profiles.id |
| `status` | text | `active`, `removed` |
| `joined_at` | timestamptz | default now() |

Unique constraint: (`class_id`, `student_id`).

### `lesson_packs`
Generated lesson plan and its approval lifecycle.

| Field | Type | Rules |
|---|---|---|
| `id` | uuid | PK |
| `class_id` | uuid | FK → classes.id |
| `teacher_id` | uuid | FK → profiles.id |
| `subject` | text | required |
| `topic` | text | required |
| `learning_goals` | jsonb | array of strings |
| `education_level` | text | required |
| `ability_context` | text | required |
| `planned_duration_minutes` | integer | > 0 |
| `lesson_plan` | jsonb | validated structure |
| `status` | text | `draft`, `approved`, `published`, `archived` |
| `version` | integer | default 1 |
| `approved_by` | uuid | FK → profiles.id, nullable |
| `approved_at` | timestamptz | nullable |
| `published_at` | timestamptz | nullable |
| `created_at` | timestamptz | default now() |
| `updated_at` | timestamptz | default now() |

### `lesson_sections`
Optional normalized section records for completion tracking.

| Field | Type | Rules |
|---|---|---|
| `id` | uuid | PK |
| `lesson_pack_id` | uuid | FK → lesson_packs.id |
| `title` | text | required |
| `description` | text | nullable |
| `sequence_no` | integer | required |
| `planned_minutes` | integer | > 0 |
| `is_completed` | boolean | default false |
| `created_at` | timestamptz | default now() |

### `differentiated_activities`
Three activity tiers attached to a lesson pack.

| Field | Type | Rules |
|---|---|---|
| `id` | uuid | PK |
| `lesson_pack_id` | uuid | FK → lesson_packs.id |
| `tier` | text | `support`, `core`, `challenge` |
| `learning_goal_refs` | jsonb | goal IDs/text |
| `content` | jsonb | activity structure |
| `created_at` | timestamptz | default now() |

Unique constraint: (`lesson_pack_id`, `tier`).

### `lesson_sessions`
Records what happened during a teaching session.

| Field | Type | Rules |
|---|---|---|
| `id` | uuid | PK |
| `lesson_pack_id` | uuid | FK → lesson_packs.id |
| `teacher_id` | uuid | FK → profiles.id |
| `session_date` | date | required |
| `remaining_minutes` | integer | >= 0 |
| `notes` | text | nullable |
| `created_at` | timestamptz | default now() |

### `lesson_session_sections`
Completion status for each section in a session.

| Field | Type | Rules |
|---|---|---|
| `id` | uuid | PK |
| `lesson_session_id` | uuid | FK → lesson_sessions.id |
| `lesson_section_id` | uuid | FK → lesson_sections.id |
| `completion_status` | text | `completed`, `unfinished` |

Unique constraint: (`lesson_session_id`, `lesson_section_id`).

### `continuation_plans`
Next-day schedule derived from unfinished work.

| Field | Type | Rules |
|---|---|---|
| `id` | uuid | PK |
| `lesson_pack_id` | uuid | FK → lesson_packs.id |
| `teacher_id` | uuid | FK → profiles.id |
| `source_session_id` | uuid | FK → lesson_sessions.id |
| `next_session_date` | date | required |
| `available_minutes` | integer | > 0 |
| `schedule` | jsonb | ordered sections and minutes |
| `status` | text | `draft`, `approved`, `published` |
| `approved_at` | timestamptz | nullable |
| `created_at` | timestamptz | default now() |

### `question_bank`
Reusable teacher-owned questions.

| Field | Type | Rules |
|---|---|---|
| `id` | uuid | PK |
| `teacher_id` | uuid | FK → profiles.id |
| `subject` | text | required |
| `topic` | text | required |
| `learning_goal` | text | required |
| `difficulty` | text | `beginner`, `intermediate`, `advanced` |
| `question_type` | text | `mcq`, `true_false` |
| `prompt` | text | required |
| `options` | jsonb | required for MCQ |
| `correct_answer` | jsonb | required |
| `explanation` | text | nullable |
| `created_at` | timestamptz | default now() |

### `quizzes`
Quiz-level metadata and approval state.

| Field | Type | Rules |
|---|---|---|
| `id` | uuid | PK |
| `class_id` | uuid | FK → classes.id |
| `teacher_id` | uuid | FK → profiles.id |
| `title` | text | required |
| `topic` | text | required |
| `learning_goals` | jsonb | array |
| `difficulty` | text | `beginner`, `intermediate`, `advanced`, `mixed` |
| `status` | text | `draft`, `approved`, `published`, `archived` |
| `due_at` | timestamptz | nullable |
| `time_limit_minutes` | integer | nullable |
| `approved_by` | uuid | FK → profiles.id, nullable |
| `approved_at` | timestamptz | nullable |
| `published_at` | timestamptz | nullable |
| `created_at` | timestamptz | default now() |

### `quiz_forms`
Three parallel versions for one quiz.

| Field | Type | Rules |
|---|---|---|
| `id` | uuid | PK |
| `quiz_id` | uuid | FK → quizzes.id |
| `form_code` | text | `A`, `B`, `C` |
| `questions` | jsonb | 10 validated questions |
| `created_at` | timestamptz | default now() |

Unique constraint: (`quiz_id`, `form_code`).

### `quiz_assignments`
Maps a quiz form to the class assignment.

| Field | Type | Rules |
|---|---|---|
| `id` | uuid | PK |
| `quiz_id` | uuid | FK → quizzes.id |
| `class_id` | uuid | FK → classes.id |
| `form_assignment_mode` | text | e.g. `same_form` or `rotating_forms` |
| `is_open` | boolean | default true |
| `created_at` | timestamptz | default now() |

For a hackathon demo, the teacher may manually choose a form or assign forms in a simple rotating order. Do not expose answer keys to students.

### `quiz_attempts`
One student's attempt for one assignment.

| Field | Type | Rules |
|---|---|---|
| `id` | uuid | PK |
| `quiz_assignment_id` | uuid | FK → quiz_assignments.id |
| `quiz_form_id` | uuid | FK → quiz_forms.id |
| `student_id` | uuid | FK → profiles.id |
| `started_at` | timestamptz | default now() |
| `submitted_at` | timestamptz | nullable |
| `score` | numeric | nullable |
| `status` | text | `in_progress`, `submitted`, `graded` |
| `visibility_warning_count` | integer | default 0 |

Unique constraint: (`quiz_assignment_id`, `student_id`) if only one attempt is allowed.

### `quiz_answers`
Student responses, without exposing answer keys.

| Field | Type | Rules |
|---|---|---|
| `id` | uuid | PK |
| `attempt_id` | uuid | FK → quiz_attempts.id |
| `question_id` | text | question identifier inside form JSON |
| `answer` | jsonb | student response |
| `is_correct` | boolean | nullable; server-calculated |
| `created_at` | timestamptz | default now() |

Unique constraint: (`attempt_id`, `question_id`).

### `assignments` (optional)
| Field | Type | Rules |
|---|---|---|
| `id` | uuid | PK |
| `class_id` | uuid | FK → classes.id |
| `teacher_id` | uuid | FK → profiles.id |
| `title` | text | required |
| `instructions` | text | required |
| `due_at` | timestamptz | required |
| `status` | text | `draft`, `published`, `archived` |
| `created_at` | timestamptz | default now() |

### `notifications` (optional)
| Field | Type | Rules |
|---|---|---|
| `id` | uuid | PK |
| `user_id` | uuid | FK → profiles.id |
| `related_type` | text | e.g. `quiz`, `assignment` |
| `related_id` | uuid | related record |
| `reminder_offset_hours` | integer | 72 or 48 |
| `scheduled_for` | timestamptz | required |
| `sent_at` | timestamptz | nullable |
| `read_at` | timestamptz | nullable |
| `created_at` | timestamptz | default now() |

Unique constraint: (`user_id`, `related_type`, `related_id`, `reminder_offset_hours`).

## 3. Relationships

- `profiles` 1—many `classes` through `teacher_id`.
- `profiles` many—many `classes` through `class_members`.
- `classes` 1—many `lesson_packs`.
- `lesson_packs` 1—many `lesson_sections`.
- `lesson_packs` 1—many `differentiated_activities`.
- `lesson_packs` 1—many `lesson_sessions`.
- `lesson_sessions` 1—many `lesson_session_sections`.
- `lesson_packs` 1—many `continuation_plans`.
- `classes` 1—many `quizzes`.
- `quizzes` 1—many `quiz_forms` (expected exactly A, B and C).
- `quizzes` 1—many `quiz_assignments`.
- `quiz_assignments` 1—many `quiz_attempts`.
- `quiz_attempts` 1—many `quiz_answers`.

## 4. Row Level Security requirements

Enable RLS on every table listed.

### Profiles
- User can read/update their own profile.
- A trusted signup flow or admin process sets role; users cannot promote themselves to teacher.
- Avoid allowing users to change `role` through ordinary profile update.

### Classes
- Teacher can select/insert/update only classes where `teacher_id = auth.uid()`.
- Student can select class details only when an active membership exists.
- Join-code lookup must use a secure function that returns limited class information; do not expose a table-wide list of codes.

### Class members
- Teacher can view memberships for their own classes.
- Student can view their own memberships.
- Student may insert a membership only through a validated join-code function.

### Lesson packs, sections and activities
- Teacher can manage content only for classes they own.
- Student can select only when parent lesson pack is `published` and student is an active class member.
- Student cannot insert/update/delete lesson content.

### Sessions and continuation plans
- Only owning teacher can read/write.
- Student can read published continuation information only if the product explicitly exposes it.

### Question bank
- Teacher can manage their own question bank.
- Students have no direct access.

### Quizzes and forms
- Teacher can manage quizzes for their own classes.
- Student can read only published assigned quiz data.
- Correct answers must not be included in student-facing responses.

### Attempts and answers
- Student can create/read their own attempt and answers, but score/correctness must be set by trusted server/database logic.
- Teacher can read attempts for quizzes in their own classes.
- Student cannot read another student's attempt.

### Notifications
- User can read/update only their own notification records.
- Scheduled function creates reminders from valid published due dates.

## 5. Example records (illustrative demo data)

### `profiles`
```json
{
  "id": "11111111-1111-4111-8111-111111111111",
  "display_name": "Demo Teacher",
  "role": "teacher"
}
```

### `classes`
```json
{
  "id": "22222222-2222-4222-8222-222222222222",
  "teacher_id": "11111111-1111-4111-8111-111111111111",
  "name": "Biology 10A",
  "subject": "Biology",
  "education_level": "Secondary",
  "join_code": "BIO10A7K"
}
```

### `lesson_packs`
```json
{
  "id": "33333333-3333-4333-8333-333333333333",
  "class_id": "22222222-2222-4222-8222-222222222222",
  "teacher_id": "11111111-1111-4111-8111-111111111111",
  "subject": "Biology",
  "topic": "Photosynthesis",
  "learning_goals": ["Explain how plants use light energy", "Identify inputs and outputs"],
  "education_level": "Secondary",
  "ability_context": "Mixed prior knowledge",
  "planned_duration_minutes": 40,
  "status": "draft",
  "version": 1
}
```

### `quiz_forms`
```json
{
  "quiz_id": "44444444-4444-4444-8444-444444444444",
  "form_code": "A",
  "questions": [
    {
      "id": "A1",
      "type": "mcq",
      "prompt": "Which gas do plants take in for photosynthesis?",
      "options": ["Oxygen", "Carbon dioxide", "Nitrogen", "Hydrogen"],
      "correct_option": 1,
      "learning_goal": "Identify inputs and outputs",
      "explanation": "Carbon dioxide is one of the inputs."
    }
  ]
}
```

This question record is a shortened illustration only; a complete form must contain 10 questions.

## 6. Indexes and constraints

Recommended indexes:
- `classes(teacher_id)`
- `classes(join_code)` unique
- `class_members(student_id, status)`
- `lesson_packs(class_id, status, created_at desc)`
- `quizzes(class_id, status, due_at)`
- `quiz_attempts(quiz_assignment_id, student_id)`
- `notifications(user_id, scheduled_for)`

Use check constraints for roles, statuses, difficulty and positive durations. Enforce unique membership and unique form code.
