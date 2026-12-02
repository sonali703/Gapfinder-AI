import type { DocumentOverview } from "./types";

export async function downloadLearningReportPdf(overview: DocumentOverview): Promise<void> {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 44;
  const maxWidth = pageWidth - margin * 2;
  let y = 48;

  const ensureSpace = (needed: number) => {
    if (y + needed > pageHeight - 48) {
      doc.addPage();
      y = 48;
    }
  };

  // Header Banner
  doc.setFillColor(15, 23, 42);
  doc.roundedRect(margin, y, maxWidth, 72, 8, 8, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.text("GapFinder AI — Learning & Readiness Report", margin + 16, y + 28);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(199, 210, 254);
  doc.text(`Study Deck: ${overview.document.title}`, margin + 16, y + 48);
  doc.text(
    `Generated: ${new Date().toLocaleDateString()}  •  Indexed Chunks: ${overview.document.chunkCount}`,
    margin + 16,
    y + 62
  );
  y += 92;

  // Summary Stats Strip
  const { stats } = overview;
  doc.setTextColor(15, 23, 42);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text("Performance Summary", margin, y);
  y += 16;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(51, 65, 85);
  doc.text(
    `Exam Readiness: ${stats.averageMastery}%   |   Mastered: ${stats.mastered}/${stats.totalConcepts}   |   Misconceptions: ${stats.misconception}   |   Blind Spots: ${stats.omission}   |   Surface: ${stats.surface}   |   Untested: ${stats.untested}`,
    margin,
    y
  );
  y += 22;

  doc.setDrawColor(203, 213, 225);
  doc.line(margin, y, pageWidth - margin, y);
  y += 20;

  // Per-Concept Breakdown
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text("Concept-by-Concept Diagnostic Breakdown", margin, y);
  y += 18;

  for (const concept of overview.concepts) {
    ensureSpace(100);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.setTextColor(30, 27, 75);
    doc.text(
      `${concept.title}  [${concept.status.toUpperCase()} — ${concept.masteryScore}%]`,
      margin,
      y
    );
    y += 14;

    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.5);
    doc.setTextColor(71, 85, 105);

    const promptLines = doc.splitTextToSize(`Prompt: ${concept.diagnosticPrompt}`, maxWidth);
    ensureSpace(promptLines.length * 12 + 10);
    doc.text(promptLines, margin, y);
    y += promptLines.length * 12 + 4;

    if (concept.lastFeedback) {
      const fbLines = doc.splitTextToSize(`Diagnosis: ${concept.lastFeedback}`, maxWidth);
      ensureSpace(fbLines.length * 12 + 8);
      doc.setTextColor(30, 41, 59);
      doc.text(fbLines, margin, y);
      y += fbLines.length * 12 + 4;
    }

    if (concept.lastMisconceptions && concept.lastMisconceptions.length > 0) {
      doc.setTextColor(190, 18, 60);
      for (const m of concept.lastMisconceptions) {
        const lines = doc.splitTextToSize(`• Misconception: ${m}`, maxWidth - 10);
        ensureSpace(lines.length * 12 + 4);
        doc.text(lines, margin + 8, y);
        y += lines.length * 12 + 2;
      }
    }

    if (concept.lastMissingPoints && concept.lastMissingPoints.length > 0) {
      doc.setTextColor(180, 83, 9);
      for (const m of concept.lastMissingPoints) {
        const lines = doc.splitTextToSize(`• Missing Point: ${m}`, maxWidth - 10);
        ensureSpace(lines.length * 12 + 4);
        doc.text(lines, margin + 8, y);
        y += lines.length * 12 + 2;
      }
    }

    if (concept.lastCitations && concept.lastCitations.length > 0) {
      doc.setTextColor(79, 70, 229);
      const refs = concept.lastCitations
        .map((c) => `Page ${c.pageNumber} (${c.sectionTitle})`)
        .join(", ");
      const refLines = doc.splitTextToSize(`Sources: ${refs}`, maxWidth);
      ensureSpace(refLines.length * 12 + 6);
      doc.text(refLines, margin, y);
      y += refLines.length * 12 + 4;
    }

    y += 10;
  }

  const slug = overview.document.title.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  doc.save(`${slug}-learning-report.pdf`);
}

export interface ExamReportPayload {
  documentTitle: string;
  totalQuestions: number;
  correctCount: number;
  wrongCount: number;
  skippedCount: number;
  positiveMarks: number;
  negativeMarks: number;
  netScore: number;
  maxScore: number;
  accuracyPercent: number;
  items: {
    question: string;
    conceptTitle: string;
    difficulty: string;
    selectedOption: string | null;
    correctOption: string;
    isCorrect: boolean;
    marksDelta: number;
    explanation: string;
    pageNumber: number;
    sectionTitle: string;
  }[];
}

export async function downloadExamReportPdf(report: ExamReportPayload): Promise<void> {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 44;
  const maxWidth = pageWidth - margin * 2;
  let y = 48;

  const ensureSpace = (needed: number) => {
    if (y + needed > pageHeight - 48) {
      doc.addPage();
      y = 48;
    }
  };

  doc.setFillColor(15, 23, 42);
  doc.roundedRect(margin, y, maxWidth, 74, 8, 8, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(17);
  doc.text("GapFinder AI — Adaptive Mock Exam Report", margin + 16, y + 28);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(199, 210, 254);
  doc.text(`Study Material: ${report.documentTitle}`, margin + 16, y + 48);
  doc.text(
    `Net Score: ${report.netScore} / ${report.maxScore}  •  Accuracy: ${report.accuracyPercent}%  •  Negative Penalty: -${report.wrongCount * report.negativeMarks}`,
    margin + 16,
    y + 62
  );
  y += 94;

  doc.setTextColor(15, 23, 42);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text("Score Breakdown", margin, y);
  y += 16;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(51, 65, 85);
  doc.text(
    `Correct: ${report.correctCount} (+${report.correctCount * report.positiveMarks})   |   Wrong: ${report.wrongCount} (-${report.wrongCount * report.negativeMarks})   |   Skipped: ${report.skippedCount} (0)   |   Knowledge Gap: ${100 - report.accuracyPercent}%`,
    margin,
    y
  );
  y += 22;

  doc.setDrawColor(203, 213, 225);
  doc.line(margin, y, pageWidth - margin, y);
  y += 20;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text("Question-by-Question Adaptive Review", margin, y);
  y += 18;

  report.items.forEach((item, idx) => {
    const qLines = doc.splitTextToSize(
      `Q${idx + 1} [${item.difficulty.toUpperCase()} • ${item.conceptTitle}] (${item.marksDelta >= 0 ? `+${item.marksDelta}` : item.marksDelta} marks): ${item.question}`,
      maxWidth
    );
    ensureSpace(qLines.length * 12 + 56);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.setTextColor(item.isCorrect ? 6 : 159, item.isCorrect ? 95 : 18, item.isCorrect ? 70 : 57);
    doc.text(qLines, margin, y);
    y += qLines.length * 12 + 4;

    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.5);
    doc.setTextColor(51, 65, 85);
    doc.text(
      `Your Answer: ${item.selectedOption ?? "Skipped"}   |   Correct: ${item.correctOption}`,
      margin + 8,
      y
    );
    y += 13;

    const expLines = doc.splitTextToSize(
      `Explanation (Page ${item.pageNumber} — ${item.sectionTitle}): ${item.explanation}`,
      maxWidth - 8
    );
    ensureSpace(expLines.length * 12 + 12);
    doc.setTextColor(71, 85, 105);
    doc.text(expLines, margin + 8, y);
    y += expLines.length * 12 + 10;
  });

  const slug = report.documentTitle.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  doc.save(`${slug}-mock-exam-report.pdf`);
}
