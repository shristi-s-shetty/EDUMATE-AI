# Edumate AI — Development Brief

## 1. Development order

Build the smallest complete teacher workflow before adding optional modules.

### Priority 0 — Project foundation
1. Confirm React + TypeScript + Vite project runs.
2. Add routing.
3. Add Supabase client using public URL and anon key.
4. Add environment variable example file without secrets.
5. Add shared layout, responsive navigation and notification/toast component.
6. Configure TypeScript types and basic form validation.

**Done when:** app runs locally, routes load and Supabase connection can be tested.

### Priority 1 — Authentication and roles
1. Sign-in page.
2. Sign-out action.
3. Profile lookup after sign-in.
4. Route guards for teacher/student.
5. Role-aware navigation.
6. Demo account labels if demo credentials are used.

**Done when:** teacher and student accounts see only their permitted navigation and protected routes reject the wrong role.

### Priority 2 — Classes and joining
1. Teacher class list.
2. Create class form.
3. Unique join code creation.
4. Class detail page.
5. Student join-by-code page.
6. Roster list.

**Done when:** teacher creates a class and a student joins using its code.

### Priority 3 — Lesson planner (highest product priority)
1. Lesson input form.
2. Input validation.
3. Loading and error states.
4. Edge Function call.
5. Response schema validation.
6. Editable lesson output.
7. Save draft.
8. Preview.

**Done when:** teacher can enter all required inputs, generate/edit/save a draft lesson pack.

### Priority 4 — Differentiated activities and approval
1. Support/Core/Challenge editor tabs.
2. Shared learning-goal display.
3. Save edits.
4. Draft status badge.
5. Approve action with confirmation.
6. Publish-to-class action.
7. Student approved-resource query.

**Done when:** a student cannot see the content before approval and publication.

### Priority 5 — Lesson continuation
1. Lesson session page.
2. Mark sections completed/unfinished.
3. Record remaining minutes.
4. Enter next-day available minutes.
5. Deterministic schedule allocator.
6. Continuation preview/editor.
7. Approve and save continuation.

**Done when:** unfinished sections move to a next-day plan that respects the time limit or clearly flags overflow.

### Priority 6 — Quiz Studio
1. Quiz setup form.
2. Difficulty selector independent from form.
3. Generate A/B/C forms.
4. Validate 10 questions per form.
5. Question editor and answer-key editor.
6. Approve and assign quiz.
7. Student quiz-taking page.
8. Submit answers and calculate objective score.
9. Teacher result table.

**Done when:** teacher can publish an approved quiz and a student can submit it and receive a stored objective score.

### Priority 7 — Optional features
Implement only if priorities 0–6 are stable:
- In-app due-date reminders at 72 and 48 hours.
- PDF export.
- Basic performance chart.
- Question bank.
- Research assistant.
- Tab visibility warning.

## 2. Page-by-page requirements

### `/login`
- Email and password fields.
- Submit/loading state.
- Helpful invalid-credentials message.
- Link to sign-in mode or demo instructions as appropriate.

### `/teacher`
- Overview cards.
- Classes list.
- Recent drafts and published packs.
- Upcoming deadlines.
- Quick action buttons.

### `/teacher/classes`
- List teacher-owned classes.
- Create class dialog/form.
- Empty state.

### `/teacher/classes/:classId`
- Class name, subject, level and join code.
- Roster.
- Published materials.
- Quiz/assignment list.

### `/teacher/lesson-planner`
- Required input form.
- Generate button.
- Loading/error state.
- Generated draft editor.

### `/teacher/materials/:id`
- Lesson plan editor.
- Support/Core/Challenge tabs.
- Preview.
- Save draft, approve and publish actions.
- State/status badge.

### `/teacher/lessons/:id/continue`
- Completion checkboxes per section.
- Remaining minutes field.
- Next-day available duration.
- Proposed continuation timeline.
- Edit and approve controls.

### `/teacher/quiz-studio`
- Topic, learning goals, difficulty, class and due date.
- A/B/C tabs.
- 10 question cards per form.
- Edit question and answer key.
- Preview, approve and assign.

### `/teacher/results`
- Quiz submissions table.
- Score, status and submitted time.
- Filter by class/quiz.

### `/student`
- Enrolled class cards.
- Upcoming work.
- Recently published resources.
- Recent results.

### `/student/join`
- Class code entry.
- Class preview and join confirmation.
- Invalid/expired code state.

### `/student/classes/:classId`
- Published materials only.
- Assigned quizzes and deadlines.
- Class resources.

### `/student/quizzes/:assignmentId`
- Instructions.
- Questions and answer controls.
- Submit confirmation.
- Optional visibility warning.

### `/student/results`
- Own results and teacher-approved feedback only.

## 3. Component list

### Shared
- `AppShell`
- `TeacherSidebar`
- `StudentNavigation`
- `PageHeader`
- `LoadingSpinner`
- `ErrorState`
- `EmptyState`
- `ConfirmDialog`
- `StatusBadge`
- `Toast`
- `FormField`

### Classes
- `ClassCard`
- `CreateClassForm`
- `JoinClassForm`
- `JoinCodeCard`
- `StudentRoster`

### Lesson planning
- `LessonPlannerForm`
- `LessonPlanEditor`
- `LessonSectionEditor`
- `DifferentiationTabs`
- `ActivityEditor`
- `MaterialPreview`
- `ApprovalPanel`
- `PublishDialog`

### Continuation
- `LessonProgressChecklist`
- `RemainingTimeInput`
- `NextDayDurationInput`
- `ContinuationTimeline`

### Quiz
- `QuizSetupForm`
- `QuizFormTabs`
- `QuestionCard`
- `QuestionEditor`
- `AnswerKeyEditor`
- `QuizPreview`
- `QuizAttemptForm`
- `QuizResultCard`

### Student
- `EnrolledClassList`
- `PublishedResourceList`
- `UpcomingWorkList`
- `StudentProgressSummary`

## 4. Database integration requirements

- Use the schema in `10_DATABASE_SCHEMA.md`.
- Generate UUIDs in PostgreSQL.
- Add foreign keys and useful indexes.
- Enable RLS for every private table.
- Use Supabase Auth user ID as profile ID.
- Store dates as `timestamptz`.
- Use transactions or database functions for multi-step join/publish/submit operations where consistency matters.
- Do not trust class IDs, role values or approval status sent by the browser.
- Keep generated content in JSONB fields after schema validation.

## 5. API integration requirements

### Supabase client
- Auth and ordinary permitted database reads/writes.
- RLS remains the final access-control layer.

### Edge Functions
- `generate-lesson-pack`: verifies teacher, validates inputs, calls AI, validates result, saves draft.
- `generate-quiz-forms`: verifies teacher, validates inputs, calls AI, validates three forms, saves draft.
- `research-assistant`: optional; returns summary and sources.
- `schedule-reminders`: optional scheduled function; creates due reminder records.

Every Edge Function must:
- Require a valid authenticated user.
- Check role and class permission.
- Validate request body.
- Apply basic input length/rate limits.
- Avoid logging secrets or sensitive student data.
- Return stable error codes and human-readable messages.

## 6. Validation rules

- Subject: required, sensible length limit.
- Topic: required, sensible length limit.
- Learning goals: at least one; reject blank goals.
- Education level: select from configured values or “Other”.
- Ability range: required short description or configured range.
- Lesson duration: positive integer within a reasonable maximum.
- Section duration: positive integer.
- Sum of section durations: must fit lesson duration.
- Remaining minutes: integer >= 0 and <= original duration.
- Next-day duration: positive integer.
- Class code: normalized case and trimmed whitespace.
- Quiz difficulty: one of Beginner, Intermediate, Advanced, Mixed.
- Quiz forms: exactly A, B, C; 10 questions each for full spec.
- Question options: multiple-choice question must have at least two options and exactly one correct option in MVP.
- Due date: valid future timestamp when creating a new assignment.
- Answers: validate question IDs belong to the assigned quiz form.
- Student cannot set score, approval state or publication state.

## 7. Error and loading states

| Situation | Required UI response |
|---|---|
| AI generation in progress | Disable duplicate generate action; show progress text |
| AI timeout/provider error | Preserve inputs; show retry |
| Invalid AI JSON | Explain output could not be validated; do not save |
| Supabase/network unavailable | Show connection error; do not claim save succeeded |
| Invalid class code | Explain code was not found or is unavailable |
| Already joined | Show class is already in the student's list |
| Unauthorized route | Redirect or show access denied |
| Save failure | Keep local edits and offer retry |
| Empty class/resources | Explain how to create/join or when content appears |
| Quiz submission in progress | Prevent duplicate submit |
| Deadline passed | Show closed status and teacher contact guidance |
| PDF failure | Show export error; preserve underlying resource |

## 8. Testing requirements

### Functional tests
- Teacher can create class.
- Student can join with valid code.
- Invalid code is rejected.
- Lesson generation returns valid structure.
- Teacher edits persist.
- Draft is not visible to student.
- Approval and publication make resource visible.
- Editing approved content requires re-approval.
- Completed lesson sections do not carry forward.
- Unfinished sections do carry forward.
- Continuation fits next-day time or flags overflow.
- A/B/C each have 10 questions.
- Difficulty is independent of form.
- Student submission is stored and objective score is correct.

### Security tests
- Student cannot access teacher routes.
- Student cannot read another student's result.
- Student cannot read draft resources.
- Teacher cannot access another teacher's private class.
- Browser cannot change role/approval status by editing request data.
- AI key is not present in built frontend files or browser network responses.

### Responsive/accessibility tests
- Check phone, tablet and laptop widths.
- Keyboard navigate forms and dialogs.
- Labels are associated with inputs.
- Focus state is visible.
- Text contrast is readable.
- Error messages are understandable.

### Demo rehearsal
- Use one topic consistently.
- Preload backup sample lesson pack.
- Test internet/API failure fallback.
- Label sample and simulated functions honestly.
- Rehearse the full teacher-to-student story.

## 9. Definition of done

The MVP is ready when the teacher can create a class, generate and edit a differentiated lesson pack, approve and publish it, record unfinished sections and create an approved next-day continuation; a student can join and view only published resources. Quiz Studio is the next priority after this core loop works.
