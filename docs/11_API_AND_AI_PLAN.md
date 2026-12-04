# Edumate AI — API and AI Plan

## 1. Goals

- Generate structured lesson packs and quiz forms.
- Keep all AI calls on the server.
- Validate all inputs and outputs.
- Store generated content as editable drafts.
- Never let the AI approve or publish content.
- Minimise data sent to the model.

## 2. Server-side API design

Use Supabase Edge Functions.

| Function | Purpose | Required role |
|---|---|---|
| `generate-lesson-pack` | Generate lesson plan and differentiated activities | Teacher |
| `generate-quiz-forms` | Generate equivalent A/B/C quiz forms | Teacher |
| `research-assistant` | Optional research summary and sources | Teacher |
| `schedule-reminders` | Optional creation of 72h/48h in-app reminders | Scheduled server task |

### Common request handling
1. Require authenticated Supabase session.
2. Verify user role from `profiles`.
3. Verify teacher owns the selected class.
4. Validate request fields and size.
5. Call AI provider with server-side key.
6. Parse and validate JSON against schema.
7. Save as draft.
8. Return saved draft ID and structured content.

## 3. AI request structure — lesson pack

Example request from frontend to Edge Function:

```json
{
  "class_id": "uuid",
  "subject": "Biology",
  "topic": "Photosynthesis",
  "learning_goals": [
    "Explain how plants use light energy",
    "Identify the inputs and outputs of photosynthesis"
  ],
  "education_level": "Secondary",
  "ability_context": "Mixed prior knowledge; some learners need vocabulary support",
  "duration_minutes": 40
}
```

Do not include student names, email addresses, grades or personal records.

## 4. Lesson-plan JSON structure

The model should return JSON matching this shape:

```json
{
  "title": "Introduction to Photosynthesis",
  "summary": "A short overview of the lesson.",
  "learning_goals": [
    "Explain how plants use light energy",
    "Identify the inputs and outputs of photosynthesis"
  ],
  "total_duration_minutes": 40,
  "sections": [
    {
      "id": "section-1",
      "title": "Starter: What do plants need?",
      "duration_minutes": 5,
      "teacher_actions": ["Show a plant image", "Ask a recall question"],
      "student_actions": ["Think individually", "Share one idea"],
      "resources": ["Plant image"],
      "check_for_understanding": "Name one thing plants need."
    }
  ],
  "differentiated_activities": {
    "support": {
      "learning_goal_refs": [0, 1],
      "instructions": "Use a labelled diagram and word bank.",
      "scaffolds": ["Word bank", "Sentence starter"],
      "task": "Label the inputs and outputs.",
      "success_criteria": ["Correctly identify the main inputs"]
    },
    "core": {
      "learning_goal_refs": [0, 1],
      "instructions": "Complete the standard explanation task.",
      "scaffolds": [],
      "task": "Explain the process using a diagram.",
      "success_criteria": ["Describe the role of light", "Identify inputs and outputs"]
    },
    "challenge": {
      "learning_goal_refs": [0, 1],
      "instructions": "Apply the concept to a new situation.",
      "scaffolds": [],
      "task": "Predict how reduced light affects the process and justify the answer.",
      "success_criteria": ["Apply the concept", "Give a reasoned explanation"]
    }
  },
  "materials": ["Diagram", "Board"],
  "exit_check": [
    {
      "question": "Name one input needed for photosynthesis.",
      "expected_answer": "Carbon dioxide, water or light energy"
    }
  ]
}
```

### Server validation
- `total_duration_minutes` equals the requested duration or is explicitly adjusted with a validation error.
- Every section duration is a positive integer.
- Section total does not exceed the requested duration.
- All three differentiated tiers exist.
- All tiers refer to the same learning goals.
- Required strings and arrays are present.
- Reject unexpected fields if strict schema mode is used.

## 5. Prompt template — lesson pack

**System prompt**

```text
You are Edumate AI, an educational planning assistant for teachers.
Create practical classroom materials from the teacher's inputs.
The teacher is the decision-maker. Your output is only a draft.
Use age-appropriate, clear language for the stated education level.
Keep Support, Core and Challenge activities aligned to exactly the same
learning goals. Change scaffolding, complexity and independence, not the
intended learning outcomes.
Respect the requested lesson duration. Return only valid JSON matching
the supplied schema. Do not include markdown fences or extra commentary.
Do not invent curriculum standards or citations.
```

**User prompt template**

```text
Prepare a lesson pack using these inputs:

Subject: {{subject}}
Topic: {{topic}}
Learning goals: {{learning_goals}}
Education level: {{education_level}}
Student ability context: {{ability_context}}
Available duration: {{duration_minutes}} minutes

Return:
1. A timed lesson plan with activities and checks for understanding.
2. Support, Core and Challenge activities aligned to the same goals.
3. Materials/resources list.
4. A short exit check.

Total planned minutes must fit the available duration.
Return JSON only using the agreed schema.
```

## 6. AI request structure — quiz forms

```json
{
  "class_id": "uuid",
  "subject": "Biology",
  "topic": "Photosynthesis",
  "learning_goals": [
    "Identify inputs and outputs",
    "Explain the role of light energy"
  ],
  "education_level": "Secondary",
  "difficulty": "Intermediate",
  "questions_per_form": 10
}
```

## 7. Quiz JSON structure

```json
{
  "title": "Photosynthesis Check",
  "topic": "Photosynthesis",
  "learning_goals": [
    "Identify inputs and outputs",
    "Explain the role of light energy"
  ],
  "difficulty": "intermediate",
  "forms": [
    {
      "form_code": "A",
      "questions": [
        {
          "id": "A1",
          "type": "mcq",
          "prompt": "Which gas is used by plants during photosynthesis?",
          "options": ["Oxygen", "Carbon dioxide", "Nitrogen", "Hydrogen"],
          "correct_option": 1,
          "explanation": "Carbon dioxide is used in photosynthesis.",
          "learning_goal_ref": 0
        }
      ]
    },
    {
      "form_code": "B",
      "questions": []
    },
    {
      "form_code": "C",
      "questions": []
    }
  ]
}
```

This abbreviated illustration shows one question in Form A; production validation requires exactly 10 questions in each of A, B and C.

### Quiz equivalence rules
- A/B/C are parallel forms, not difficulty bands.
- Difficulty is selected once and applies to all forms.
- Each form covers the same learning goals in a comparable balance.
- Questions may use different wording, values or examples.
- Do not simply copy the same question 30 times.
- Teacher must inspect the questions and correct answers before approval.

### Quiz prompt template

```text
Create three equivalent quiz forms: A, B and C.
Each form must contain exactly 10 objective questions.
All forms must assess the same topic and learning goals with comparable
coverage and intended difficulty.
The selected difficulty applies to all three forms; A/B/C are not
difficulty levels.
Difficulty: {{difficulty}}
Education level: {{education_level}}
Subject: {{subject}}
Topic: {{topic}}
Learning goals: {{learning_goals}}

Use only these question types: mcq and true_false.
For MCQ, provide four options and exactly one correct_option index.
Include a short explanation and learning_goal_ref.
Return valid JSON only. Do not include markdown fences.
```

## 8. AI research assistant (optional)

Request:
```json
{
  "question": "Explain recent classroom approaches to teaching photosynthesis.",
  "education_level": "Secondary"
}
```

Response:
```json
{
  "summary": "Concise explanation...",
  "sources": [
    {
      "title": "Source title",
      "url": "https://example.org/resource",
      "publisher": "Publisher"
    }
  ],
  "verification_note": "Check sources and curriculum fit before using this material."
}
```

Do not fabricate sources. If provider search is unavailable, return a clearly labelled general explanation with no invented citations, or defer the feature.

## 9. Lesson continuation logic

Do not ask the language model to calculate the final schedule alone.

Application logic:
1. Load original lesson sections and durations.
2. Load teacher's completed/unfinished status.
3. Exclude completed sections from the carry-forward list.
4. Add unfinished sections to the next session.
5. Compare their required minutes with next-day available minutes.
6. If total fits, schedule them in order.
7. If not, split a section where pedagogically reasonable or flag the remainder for another session.
8. Let teacher edit and approve.
9. Store continuation as a draft until approved.

## 10. Error handling

Suggested stable error codes:
- `UNAUTHENTICATED`
- `FORBIDDEN_ROLE`
- `CLASS_ACCESS_DENIED`
- `INVALID_INPUT`
- `AI_PROVIDER_UNAVAILABLE`
- `AI_RATE_LIMITED`
- `AI_INVALID_JSON`
- `AI_SCHEMA_VALIDATION_FAILED`
- `DATABASE_SAVE_FAILED`

Frontend should preserve teacher inputs on all errors and provide a retry action where safe. Do not save invalid model output as a usable draft.

## 11. API key protection

- Store `OPENROUTER_API_KEY` in Supabase Edge Function secrets.
- Never expose it in React code, Vite `VITE_*` variables, HTML or browser storage.
- Never commit secrets to GitHub.
- Use the authenticated user's Supabase session to authorize the function.
- Validate role and class ownership inside the function.
- Add request size and rate limits.
- Avoid logging prompts containing sensitive information.
- Use only minimal, non-identifying teaching context in model requests.

## 12. Provider selection

The supplied research identifies OpenRouter as a strong option for access to multiple models and Gemini as a possible cost-conscious alternative. Select one provider for the MVP; do not build multi-provider routing during the hackathon. Regardless of provider, the key must remain server-side. fileciteturn0file1L97-L116
