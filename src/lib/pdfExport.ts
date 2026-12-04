import { jsPDF } from 'jspdf';
import type { QuizQuestionWithKey } from '../types/database';

function addFooterPageNumbers(doc: jsPDF): void {
  const pageCount = doc.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFontSize(9);
    doc.setTextColor(100);
    doc.text(
      `Edumate AI — Page ${i} of ${pageCount}`,
      doc.internal.pageSize.getWidth() / 2,
      doc.internal.pageSize.getHeight() - 10,
      { align: 'center' }
    );
  }
}

export function exportLessonPackPdf(params: {
  title: string;
  subject: string;
  topic: string;
  className: string;
  educationLevel: string;
  status: string;
  approvedAt: string | null;
  learningGoals: string[];
  sections: { title: string; planned_minutes: number; description?: string | null }[];
  activities: { tier: string; content: Record<string, unknown> }[];
}): void {
  if (params.status !== 'approved' && params.status !== 'published') {
    throw new Error('Only teacher-approved or published lesson packs can be exported to PDF.');
  }

  const doc = new jsPDF();
  let y = 18;
  const lineH = 6;
  const maxW = 180;

  const writeWrapped = (text: string, fontSize = 10, bold = false) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(fontSize);
    doc.setTextColor(25);
    const lines = doc.splitTextToSize(text, maxW) as string[];
    for (const line of lines) {
      if (y > 275) {
        doc.addPage();
        y = 18;
      }
      doc.text(line, 15, y);
      y += lineH;
    }
  };

  writeWrapped(params.title || `${params.subject}: ${params.topic}`, 16, true);
  y += 2;
  writeWrapped(
    `Class: ${params.className} | Subject: ${params.subject} | Level: ${params.educationLevel}`,
    10
  );
  writeWrapped(
    `Status: ${params.status.toUpperCase()} | Approved: ${
      params.approvedAt ? new Date(params.approvedAt).toLocaleDateString() : 'Verified'
    }`,
    9
  );
  y += 4;

  writeWrapped('Learning Goals', 12, true);
  params.learningGoals.forEach((g, idx) => writeWrapped(`${idx + 1}. ${g}`, 10));
  y += 4;

  writeWrapped('Lesson Sections', 12, true);
  params.sections.forEach((sec, idx) => {
    writeWrapped(`${idx + 1}. ${sec.title} (${sec.planned_minutes} min)`, 10, true);
    if (sec.description) writeWrapped(`   ${sec.description}`, 9);
  });
  y += 4;

  writeWrapped('Differentiated Activities (Support / Core / Challenge)', 12, true);
  for (const act of params.activities) {
    writeWrapped(`[${act.tier.toUpperCase()}]`, 10, true);
    if (act.content.instructions) writeWrapped(`Instructions: ${String(act.content.instructions)}`, 9);
    if (act.content.task) writeWrapped(`Task: ${String(act.content.task)}`, 9);
    y += 2;
  }

  addFooterPageNumbers(doc);
  doc.save(`${params.topic.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-lesson-pack.pdf`);
}

export function exportQuizPdf(params: {
  title: string;
  topic: string;
  className: string;
  difficulty: string;
  status: string;
  formCode: 'A' | 'B' | 'C';
  questions: QuizQuestionWithKey[];
  includeAnswerKey: boolean;
}): void {
  if (params.status !== 'approved' && params.status !== 'published') {
    throw new Error('Only teacher-approved or published quizzes can be exported to PDF.');
  }

  const doc = new jsPDF();
  let y = 18;
  const maxW = 180;

  const writeWrapped = (text: string, size = 10, bold = false) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(size);
    doc.setTextColor(25);
    const lines = doc.splitTextToSize(text, maxW) as string[];
    for (const line of lines) {
      if (y > 275) {
        doc.addPage();
        y = 18;
      }
      doc.text(line, 15, y);
      y += 6;
    }
  };

  writeWrapped(`${params.title} — Form ${params.formCode}`, 15, true);
  writeWrapped(`Class: ${params.className} | Topic: ${params.topic} | Difficulty: ${params.difficulty}`, 10);
  y += 4;

  params.questions.forEach((q, idx) => {
    writeWrapped(`${idx + 1}. ${q.prompt}`, 10, true);
    q.options.forEach((opt, optIdx) => {
      const label = String.fromCharCode(65 + optIdx);
      writeWrapped(`   ${label}) ${opt}`, 9);
    });
    if (params.includeAnswerKey && q.correct_option !== undefined) {
      const ansLabel =
        typeof q.correct_option === 'number'
          ? String.fromCharCode(65 + q.correct_option)
          : String(q.correct_option);
      writeWrapped(`   Answer: ${ansLabel}${q.explanation ? ` — ${q.explanation}` : ''}`, 9, true);
    }
    y += 2;
  });

  addFooterPageNumbers(doc);
  doc.save(`${params.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-form-${params.formCode}.pdf`);
}

export function exportPerformanceReportPdf(params: {
  className: string;
  quizTitle: string;
  rows: { studentName: string; status: string; score: string; submittedAt: string; warnings: number }[];
}): void {
  const doc = new jsPDF();
  let y = 18;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text(`Performance Summary: ${params.quizTitle}`, 15, y);
  y += 8;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(`Class: ${params.className} | Generated: ${new Date().toLocaleString()}`, 15, y);
  y += 10;

  params.rows.forEach((r, idx) => {
    if (y > 275) {
      doc.addPage();
      y = 18;
    }
    doc.text(
      `${idx + 1}. ${r.studentName} | ${r.status} | Score: ${r.score} | Submitted: ${r.submittedAt} | Warnings: ${r.warnings}`,
      15,
      y
    );
    y += 7;
  });

  addFooterPageNumbers(doc);
  doc.save(`results-${params.quizTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.pdf`);
}
