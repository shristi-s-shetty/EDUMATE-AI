# Edumate AI — Final Product Specification

## 1. Product overview

**Product name:** Edumate AI

**Official problem statement:**  
“Teachers spend significant time preparing lessons, worksheets, differentiated activities and feedback for mixed-ability classrooms. Build an assistant that uses a teacher's topic and learning goals to prepare classroom-ready materials while keeping the teacher in control of every final output.”

**Product vision:** Edumate AI is a teacher-controlled preparation workspace. A teacher enters a topic and learning goals; the system prepares a structured lesson and differentiated materials, then lets the teacher edit, approve and share them. It also helps carry unfinished lesson sections into the next day's schedule.

The product may support school, higher secondary, college and higher education contexts in the long term. The MVP should use a small number of representative levels and one polished classroom workflow.

Research in the supplied materials reports that lesson preparation accounts for about 14% of teachers' task-based working time across participating OECD systems; just over three in ten teachers report too much lesson preparation as a stressor. These findings establish the problem's relevance, not a guaranteed Edumate outcome. fileciteturn0file1L48-L57

## 2. Product principles

1. **Teacher remains in control:** AI output is a draft until the teacher approves it.
2. **Same goals, different support:** Support, Core and Challenge adapt the learning pathway while retaining shared learning goals.
3. **Classroom-ready structure:** Generate usable lesson sections, timings, activities and checks, not just chat text.
4. **Honest AI:** show errors and uncertainty; teachers verify content and answer keys.
5. **Privacy by design:** do not send student names or personal details to the AI provider.
6. **Honest assessment monitoring:** visibility events are limited signals, not proof of cheating.

The research summary explicitly says no specific Edumate time savings, grade improvements or field implementation claims are established. It also says tab switching does not prevent cheating. fileciteturn0file0L21-L31

## 3. User roles

### Teacher
Can create classes, generate and edit content, approve/publish resources, manage quizzes, set deadlines and review class results.

### Student
Can join classes, view published resources, view assigned work, attempt quizzes, submit work and view their own permitted results/feedback.

### Administrator (not in MVP)
Potential future role for school-level account administration. Do not build this role for the hackathon.

## 4. Teacher dashboard

### Overview
- Summary cards: classes, draft materials, published resources, upcoming deadlines.
- Recent activity list.
- Quick actions: Create class, Plan lesson, Create quiz.
- Use sample metrics only when clearly labelled.

### Classes
- Create class: name, subject, education level, optional description.
- Generate unique joining code.
- View class roster and class resources.
- Copy/regenerate joining code with confirmation.
- Remove a student only with an explicit confirmation.

### Student roster
- Student display name and membership status.
- Do not expose unnecessary personal details.
- Demo roster must be labelled as sample data.

### AI Lesson Planner
Required inputs:
- Subject
- Topic
- Learning goals
- Education level
- Student ability range/context
- Available teaching duration

Generated content:
- Lesson title and summary
- Learning objectives
- Ordered lesson sections
- Duration per section
- Teaching approach and materials
- Teacher prompts/examples
- Quick formative check
- Optional homework/follow-up

Every field is editable. Show generation state and draft status.

### Differentiated learning materials
Three parallel tiers:
- **Support:** simpler entry point, vocabulary support, worked examples, prompts and guided practice.
- **Core:** expected-level activity aligned to the learning goals.
- **Challenge:** deeper reasoning, transfer, extension or independent application.

All tiers must preserve the same learning goals. Differentiation should be based on task design and support, not merely assigning students to fixed ability groups.

### Lesson duration and next-day continuation
Teacher records:
- Which sections were completed.
- Which sections remain unfinished.
- Actual remaining minutes (if relevant).
- Next day's available teaching duration.

The app:
1. Retains completed sections as lesson history.
2. Carries unfinished sections into a continuation plan.
3. Fits the continuation to the next available duration.
4. Splits or flags content that cannot fit.
5. Allows teacher edits.
6. Requires teacher approval before the continuation becomes the active plan.

The schedule calculation should be deterministic in the application, not left entirely to an AI model. AI may rewrite activity instructions, but the app must validate the minute totals.

### Question bank
- Store reusable questions by subject, topic, learning goal, type and difficulty.
- Supported MVP types: multiple choice and true/false.
- Question records include prompt, options, correct answer, explanation and tags.
- Teacher can add, edit, preview and select questions.
- Keep question bank optional if time is short.

### Quiz Studio
Inputs:
- Quiz title
- Class
- Topic and learning goals
- Difficulty: Beginner, Intermediate, Advanced or Mixed
- Question count: 10 per form for the specified A/B/C workflow
- Optional time limit and due date

Output:
- Form A: 10 questions
- Form B: 10 questions
- Form C: 10 questions

A/B/C are equivalent forms, not difficulty levels. The selected difficulty applies to all three forms. Forms should assess the same learning goals and have comparable intended difficulty, while using different wording, values or examples. Teacher reviews and edits questions and answer keys before approval and assignment.

### Deadlines and reminders
- Assignments and quizzes have a due date/time and timezone.
- In-app reminders are planned for 72 hours and 48 hours before due time.
- Avoid duplicate reminders if a deadline is edited.
- For the hackathon, reminders can be implemented as in-app notification records generated by a scheduled server function. If scheduling is not reliable within the available time, show deadline cards and label reminders as planned rather than simulated as delivered.

### Student performance analysis
MVP:
- Submission status, score, submission time and class-level score summary.
- Teacher can inspect individual results for their own class.
- Student sees only their own result.

Later:
- Topic-level trends and suggested revision areas.
- Avoid predictive labels or claims about ability based on small samples.
- AI may draft feedback, but teacher approves it before student visibility.

### PDF export
Optional:
- Export approved lesson plans, worksheets, quizzes and simple reports.
- Generate PDFs from the displayed, teacher-approved content.
- Include title, subject, class, date and page numbers where practical.
- Never export a draft as if it were approved.

### AI research assistant
Optional side panel:
- Teacher asks a subject/topic research question.
- Server-side AI request returns a concise summary and source URLs when available.
- Display sources separately from generated explanation.
- Tell the teacher to verify facts and curriculum fit.
- Do not send student names, grades or private records to the research provider.

## 5. Student dashboard

### Overview
- Enrolled classes.
- Upcoming assignments/quizzes.
- Recently published resources.
- Recent results and teacher-approved feedback.

### Join class
- Enter class code.
- Show class details before confirming join.
- Prevent duplicate enrolment.

### Class page
- Class name and teacher display name (if configured).
- Published lesson packs and resources.
- Assignments and quizzes.
- Deadlines and submission status.

### Quiz attempt
- Display instructions and deadline.
- Present the assigned form only.
- Save answers safely and submit.
- Show score only according to teacher settings.
- Warn before leaving if a quiz is in progress.

### Progress
- Own scores and submission history.
- Teacher-approved feedback.
- Suggested revision materials, where available.

## 6. User journeys

### Teacher journey
1. Sign in as Teacher.
2. Open or create a class.
3. Copy the joining code.
4. Open AI Lesson Planner.
5. Enter subject, topic, goals, education level, ability range and duration.
6. Generate a lesson pack.
7. Edit lesson sections and Support/Core/Challenge activities.
8. Preview and approve the pack.
9. Publish to the selected class.
10. After teaching, mark completed and unfinished sections.
11. Enter next-day duration.
12. Review and approve the continuation.
13. Create a quiz, inspect A/B/C forms and approve.
14. Review submissions and scores.

### Student journey
1. Sign in as Student.
2. Join with a class code.
3. Open enrolled class.
4. View published resources.
5. Open assigned quiz or assignment.
6. Complete and submit.
7. View permitted score and approved feedback.

## 7. AI generation workflow

1. Frontend validates teacher inputs.
2. Frontend calls a server-side function with authenticated user context.
3. Server verifies that the user is a teacher and belongs to the selected class.
4. Server constructs a constrained prompt and calls the selected AI provider.
5. Server validates the returned JSON against a schema.
6. Invalid output is retried once or returned as a clear error.
7. Valid output is saved as a draft in Supabase.
8. Frontend renders editable fields.
9. Teacher reviews and approves.
10. Only then can the resource be published.

Never put provider API keys in frontend code. OpenRouter, if selected, must be called from a secure server-side function.

## 8. Teacher approval workflow

Status model:
- `draft`: generated or edited, not approved.
- `approved`: teacher approved content, not yet visible to students.
- `published`: approved and made available to the selected class.
- `archived`: no longer active.

Any content change after approval must invalidate the approval or create a new version requiring re-approval. Store `approved_by`, `approved_at`, `published_at` and version information.

## 9. Assessment integrity warnings

Optional quiz signals:
- Request fullscreen after a student action where supported.
- Listen for browser `visibilitychange` and focus changes.
- Display a neutral warning if the quiz page becomes hidden.
- Store event count/time only if disclosed in the quiz instructions.

Limitations must be visible: the browser cannot reliably see other apps, other devices or what a student is doing elsewhere. Tab visibility changes do not prove cheating and cannot fully prevent it. Do not automatically penalise students based only on these events.

## 10. Responsive design requirements

- Mobile-first layouts; usable on phones, tablets and laptops.
- Teacher navigation may use a collapsible sidebar on smaller screens.
- Forms use clear labels, validation messages and sensible grouping.
- Tables become cards or horizontally scrollable sections on narrow screens.
- Buttons have clear text labels and touch-friendly sizes.
- Maintain readable contrast, keyboard access and visible focus.
- Loading, empty, success and error states must be designed, not left blank.

## 11. Product differentiation

Edumate is not differentiated by the underlying language model. Its value is the connected workflow: structured lesson planning, synchronized Support/Core/Challenge materials, teacher approval, lesson continuation and class-scoped publishing. The supplied research report identifies this combination as the strongest practical differentiation. fileciteturn0file1L15-L24

## 12. Scope boundary

The MVP prioritises the lesson pack, teacher approval and lesson continuation. Quiz Studio, student portal and basic scoring support the demonstration. PDF export, reminders, analytics and research assistant are optional. Full school ERP, complex messaging, essay auto-grading and heavy proctoring are postponed. fileciteturn0file1L149-L194
