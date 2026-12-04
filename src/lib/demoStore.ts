// Deterministic helpers + clearly-labelled Demo Sandbox dataset

import type { QuizQuestionWithKey } from '../types/database';

export function generateJoinCode(length = 8): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  const arr = new Uint32Array(length);
  crypto.getRandomValues(arr);
  for (let i = 0; i < length; i++) {
    code += chars[arr[i] % chars.length];
  }
  return code;
}

export interface ContinuationScheduleItem {
  lesson_section_id: string;
  title: string;
  sequence_no: number;
  planned_minutes: number;
  allocated_minutes: number;
  overflow: boolean;
}

export function allocateContinuationSchedule(
  unfinishedSections: { id: string; title: string; sequence_no: number; planned_minutes: number }[],
  availableMinutes: number
): { schedule: ContinuationScheduleItem[]; totalRequired: number; hasOverflow: boolean } {
  let remaining = Math.max(0, availableMinutes);
  let totalRequired = 0;
  let hasOverflow = false;

  const sorted = [...unfinishedSections].sort((a, b) => a.sequence_no - b.sequence_no);
  const schedule: ContinuationScheduleItem[] = sorted.map((sec) => {
    totalRequired += sec.planned_minutes;
    let allocated = 0;
    let overflow = false;

    if (remaining >= sec.planned_minutes) {
      allocated = sec.planned_minutes;
      remaining -= allocated;
    } else if (remaining > 0) {
      allocated = remaining;
      remaining = 0;
      overflow = true;
      hasOverflow = true;
    } else {
      allocated = 0;
      overflow = true;
      hasOverflow = true;
    }

    return {
      lesson_section_id: sec.id,
      title: sec.title,
      sequence_no: sec.sequence_no,
      planned_minutes: sec.planned_minutes,
      allocated_minutes: allocated,
      overflow,
    };
  });

  return { schedule, totalRequired, hasOverflow };
}

export function buildSampleQuizQuestions(
  formCode: 'A' | 'B' | 'C',
  topic: string
): QuizQuestionWithKey[] {
  const stems: Record<'A' | 'B' | 'C', string[]> = {
    A: [
      `Which primary concept best explains ${topic}?`,
      `What is a key input required during ${topic}?`,
      `Which outcome directly results from ${topic}?`,
      `True or False: ${topic} occurs without any energy or driving factor.`,
      `Which structure or component plays the central role in ${topic}?`,
      `If a limiting factor decreases, how does ${topic} respond?`,
      `Which statement accurately summarizes the main stages of ${topic}?`,
      `True or False: Observable evidence can be used to measure ${topic}.`,
      `Which variable should be kept constant when testing ${topic}?`,
      `How does ${topic} connect to broader system balance?`,
    ],
    B: [
      `In ${topic}, which factor initiates the core process?`,
      `Which pair lists an essential input and output of ${topic}?`,
      `Why is ${topic} essential for the surrounding system?`,
      `True or False: Changing environmental conditions never affects ${topic}.`,
      `Which component captures or transforms resources in ${topic}?`,
      `When conditions become optimal, what happens to the rate of ${topic}?`,
      `Which sequence correctly orders the steps of ${topic}?`,
      `True or False: Byproducts from ${topic} can be reused elsewhere.`,
      `In a classroom experiment on ${topic}, what acts as the control?`,
      `Which conclusion is supported by standard data on ${topic}?`,
    ],
    C: [
      `Which mechanism drives the key transformation in ${topic}?`,
      `What happens if an essential reactant or resource in ${topic} is removed?`,
      `Which comparison correctly distinguishes inputs from outputs in ${topic}?`,
      `True or False: ${topic} relies on specific conditions to proceed efficiently.`,
      `Where does the critical conversion step of ${topic} take place?`,
      `How would doubling an under-supplied factor initially alter ${topic}?`,
      `Which explanation best links structure to function in ${topic}?`,
      `True or False: Every stage of ${topic} produces identical outputs.`,
      `Which measurement best tracks progress during ${topic}?`,
      `Which real-world scenario demonstrates ${topic} in action?`,
    ],
  };

  return stems[formCode].map((prompt, idx) => {
    const isTf = prompt.startsWith('True or False:');
    return {
      id: `${formCode}${idx + 1}`,
      type: isTf ? 'true_false' : 'mcq',
      prompt,
      options: isTf
        ? ['True', 'False']
        : [
            `Distractor option 1 for ${formCode}${idx + 1}`,
            `Key concept verified for ${topic} (${formCode}${idx + 1})`,
            `Distractor option 3 for ${formCode}${idx + 1}`,
            `Distractor option 4 for ${formCode}${idx + 1}`,
          ],
      correct_option: isTf ? (idx % 2 === 0 ? 1 : 0) : 1,
      explanation: `Sample explanation for ${formCode}${idx + 1} covering ${topic}.`,
      learning_goal_ref: idx % 2,
    };
  });
}

export const DEMO_IDS = {
  teacherId: '11111111-1111-4111-8111-111111111111',
  studentId: '22222222-2222-4222-8222-222222222222',
  classId: '22222222-2222-4222-8222-222222222223',
  packId: '33333333-3333-4333-8333-333333333334',
  quizId: '55555555-5555-4555-8555-555555555551',
  assignmentId: '66666666-6666-4666-8666-666666666661',
};
