# Edumate AI — MVP and Feature Scope

**Purpose:** Define what the hackathon build must do, what may be added if time permits, and what should wait.  
**Primary requirement:** Help teachers prepare classroom-ready lessons, differentiated activities, worksheets, questions and feedback for mixed-ability classrooms, while keeping teachers in control of final outputs.

## 1. Product rule

Every AI-generated item starts as **Draft — needs teacher review**. It must remain editable. Only a teacher can approve and publish it. Students can access only approved and published material.

## 2. MVP features

The MVP is the smallest coherent product that demonstrates the official problem. The first four features below are the core demo; remaining features support the workflow.

### MVP-01 — Role-based access and authentication
- Teacher and Student roles.
- Supabase Authentication for sign-in.
- Demo accounts may be used during judging, but must be clearly labelled.
- A user's role is stored in the database and enforced by database policies, not just by hiding buttons.

**Acceptance criteria**
- A teacher can sign in and reach teacher pages.
- A student can sign in and reach student pages.
- A student cannot access teacher-only pages or data by changing a URL.
- Signed-out users are redirected to sign-in.
- Demo mode/sample data is visibly labelled if used.

### MVP-02 — Class creation and joining
- Teacher creates a class with name, subject and education level.
- System creates a unique, non-guessable joining code.
- Student enters the code to request/join the class.
- Teacher sees the class roster.

**Acceptance criteria**
- A teacher can create and reopen a class.
- Every class has a unique join code.
- A valid code joins the student to the correct class.
- An invalid code shows a helpful error.
- Duplicate membership is prevented.
- Students cannot see classes they have not joined.

### MVP-03 — AI lesson planner
Inputs:
- Subject
- Topic
- Learning goals
- Education level
- Student ability range/context
- Available lesson duration in minutes

Output:
- Lesson title and objectives
- Timed lesson sections
- Activities/resources
- Understanding check
- Suggested materials

**Acceptance criteria**
- Required inputs are validated before generation.
- The generated plan includes sections with durations.
- Total planned duration does not exceed the entered duration.
- Output is displayed in editable fields.
- Generation errors show a retry option without losing entered inputs.
- New output is saved as a draft.
- It is not visible to students before approval and publishing.

### MVP-04 — Differentiated learning pack
- Generate Support, Core and Challenge activities from the same learning goals.
- Each tier adapts scaffolding, complexity or independence; it must not change the intended learning goal.
- Teacher can edit each tier.

**Acceptance criteria**
- All three tiers are present.
- Each tier references the same learning goals.
- Support includes more guidance or scaffolding.
- Core provides expected-level practice.
- Challenge extends reasoning, application or complexity.
- All tier content is editable and remains draft until approved.

### MVP-05 — Teacher review, approval and publishing
- Teacher previews the lesson and associated materials.
- Teacher can edit, approve, and publish to a selected class.
- Store reviewer and approval time.

**Acceptance criteria**
- Draft, Approved and Published states are visually distinct.
- Editing a draft changes the saved content.
- A teacher must explicitly approve before publishing.
- Students cannot retrieve draft or merely approved-but-unpublished content.
- The system records who approved and when.
- A later edit to published content returns it to draft or requires a new approval.

### MVP-06 — Lesson completion and next-day continuation
- Teacher marks each lesson section complete or unfinished.
- Teacher records remaining minutes.
- Teacher enters the next day's available duration.
- App carries unfinished sections forward and proposes a revised schedule.
- Teacher reviews and approves the new schedule.

**Acceptance criteria**
- Teacher can mark sections complete/unfinished.
- Remaining minutes and next-day duration accept only positive, valid values.
- Completed sections are not automatically repeated.
- Unfinished sections appear in the next-day plan.
- Proposed section timings fit within next-day available minutes; if they do not, the app clearly splits or flags the overflow.
- Teacher can edit and approve the continuation.
- The original lesson plan remains available as history.

### MVP-07 — Student class hub
- Student sees enrolled classes.
- Student sees only teacher-approved, published learning resources.
- Student sees assigned quizzes/assignments and due dates.

**Acceptance criteria**
- Student sees only classes they belong to.
- Student cannot see teacher drafts.
- Resource title, type and publication date are displayed.
- Empty states explain how to join a class or when content will appear.

### MVP-08 — Basic Quiz Studio and attempt
- Create quiz with three equivalent forms A, B and C.
- Each form has 10 questions.
- Difficulty is a separate setting: Beginner, Intermediate, Advanced or Mixed.
- Teacher previews, edits, approves and assigns.
- Student attempts and submits a quiz.
- Auto-score objective question types only.

**Acceptance criteria**
- Form A, B and C each contain 10 questions.
- Difficulty selection is independent of form selection.
- All forms align to the same topic and learning goals and intended difficulty.
- Teacher can edit questions and answer keys before approval.
- Students see only the assigned approved form.
- Student submission is stored once and duplicate submissions are handled clearly.
- Score is calculated only for supported objective question types.
- If the AI cannot create valid JSON, show an error and allow retry or sample fallback.

**Scope note:** If time is tight, deliver the full Quiz Studio as a clearly labelled sample-data demo, but do not claim live AI generation if it is not connected.

### MVP-09 — Basic teacher results view
- Teacher sees quiz attempts, scores and submission status.
- Keep analytics descriptive, not predictive.

**Acceptance criteria**
- Teacher can view submissions for their class quiz.
- Score and submission time are shown.
- A student cannot see another student's result.
- No unsupported claims about learning improvement are made.

## 3. Optional features (only after MVP is stable)

- In-app deadline reminders scheduled for 72 hours and 48 hours before due time.
- PDF export for lesson plans, worksheets, quizzes and reports.
- Question bank with tags, topic, learning goal and difficulty.
- AI research assistant side panel with source links and a teacher verification reminder.
- Basic learning suggestions based on quiz outcomes.
- Simple class performance chart.
- Assignment upload/submission and teacher feedback.
- Student tab-visibility warning during an active quiz.
- Resource library and reusable lesson templates.

## 4. Features to postpone

- Email, SMS and push notification infrastructure.
- Full school ERP: attendance, fees, transport, timetable and parent portal.
- Real-time messaging or video classes.
- Essay auto-grading or high-stakes automated assessment.
- Predictive student analytics.
- Custom AI model training.
- Complex multi-school administration.
- Lockdown browser, webcam monitoring or claims of cheating prevention.
- Large curriculum/content library.
- Complex billing, subscription or payment features.
- Decorative animations that do not improve usability.

## 5. Delivery priority

1. Lesson planner and editable plan.
2. Support/Core/Challenge pack.
3. Teacher review, approval and publishing.
4. Lesson continuation.
5. Class join and student access to approved resources.
6. Quiz Studio and student quiz attempt.
7. Results view.
8. Optional reminders, PDF, research panel and charts.

## 6. Evidence and honesty requirements

Research supports the importance of teacher preparation workload and teacher autonomy. It does not prove Edumate saves a specific number of hours, guarantees higher grades, or has been field-tested in schools. Browser tab-switch detection does not prevent cheating or guarantee test integrity. Describe these as limitations, not capabilities.
