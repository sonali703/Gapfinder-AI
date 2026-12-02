import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { listDocuments, updateConceptEvaluation } from "@/lib/store";
import type { CitationSnippet, ConceptNode, GapStatus } from "@/lib/types";

const QuizResultsSchema = z.object({
  documentId: z.string().min(1),
  mode: z.enum(["quiz", "exam"]),
  items: z
    .array(
      z.object({
        conceptTitle: z.string(),
        question: z.string(),
        selectedOption: z.string().nullable(),
        correctOption: z.string(),
        isCorrect: z.boolean(),
        explanation: z.string(),
        pageNumber: z.number().int().min(1),
        sectionTitle: z.string(),
      })
    )
    .min(1),
});

function matchConcept(concepts: ConceptNode[], conceptTitle: string, question: string): ConceptNode | null {
  if (concepts.length === 0) return null;
  const target = conceptTitle.trim().toLowerCase();

  const exact = concepts.find((c) => c.title.trim().toLowerCase() === target);
  if (exact) return exact;

  const partial = concepts.find(
    (c) =>
      c.title.toLowerCase().includes(target) ||
      target.includes(c.title.toLowerCase())
  );
  if (partial) return partial;

  const queryWords = new Set(
    `${conceptTitle} ${question}`
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length > 2)
  );

  let bestConcept = concepts[0];
  let bestOverlap = -1;
  for (const c of concepts) {
    const words = `${c.title} ${c.summary}`
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/);
    let overlap = 0;
    for (const w of words) {
      if (queryWords.has(w)) overlap++;
    }
    if (overlap > bestOverlap) {
      bestOverlap = overlap;
      bestConcept = c;
    }
  }
  return bestConcept;
}

export async function POST(req: NextRequest) {
  try {
    const parsed = QuizResultsSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid quiz results payload." }, { status: 400 });
    }

    const { documentId, mode, items } = parsed.data;
    const allDocs = await listDocuments();
    const overview = allDocs.find((d) => d.document.id === documentId);
    if (!overview) {
      return NextResponse.json({ error: "Study deck not found." }, { status: 404 });
    }

    const grouped = new Map<
      string,
      { concept: ConceptNode; entries: typeof items }
    >();

    for (const item of items) {
      const matched = matchConcept(overview.concepts, item.conceptTitle, item.question);
      if (!matched) continue;
      const bucket = grouped.get(matched.id) ?? { concept: matched, entries: [] };
      bucket.entries.push(item);
      grouped.set(matched.id, bucket);
    }

    const label = mode === "exam" ? "Mock Exam" : "Practice Quiz";

    for (const { concept, entries } of grouped.values()) {
      const total = entries.length;
      const correct = entries.filter((e) => e.isCorrect).length;
      const wrongEntries = entries.filter((e) => !e.isCorrect);
      const score = Math.round((correct / total) * 100);

      let status: Exclude<GapStatus, "untested"> = "mastered";
      if (score < 45) {
        status = "misconception";
      } else if (score < 80) {
        status = "omission";
      }

      const misconceptions: string[] = [];
      const missingPoints: string[] = [];

      for (const w of wrongEntries) {
        if (w.selectedOption) {
          misconceptions.push(
            `In ${label}, selected "${w.selectedOption}" instead of "${w.correctOption}" (${w.question})`
          );
        } else {
          missingPoints.push(
            `Unanswered in ${label}: "${w.question}" — expected "${w.correctOption}"`
          );
        }
        missingPoints.push(`Page ${w.pageNumber} (${w.sectionTitle}): ${w.explanation}`);
      }

      const citations: CitationSnippet[] = wrongEntries.slice(0, 3).map((w, idx) => ({
        chunkId: `${concept.id}_quiz_cit_${idx}`,
        pageNumber: w.pageNumber,
        sectionTitle: w.sectionTitle,
        excerpt: w.explanation,
        similarity: 0.9,
      }));

      const feedback =
        wrongEntries.length === 0
          ? `${label}: Answered all ${total}/${total} question(s) correctly for ${concept.title}.`
          : `${label}: Answered ${correct}/${total} correctly (${score}%). ${wrongEntries.length} gap(s) detected and logged for revision.`;

      await updateConceptEvaluation({
        conceptId: concept.id,
        status,
        masteryScore: score,
        feedback,
        misconceptions: misconceptions.slice(0, 4),
        missingPoints: missingPoints.slice(0, 4),
        citations: citations.length > 0 ? citations : concept.lastCitations ?? [],
      });
    }

    const updatedDocs = await listDocuments();
    const updatedOverview = updatedDocs.find((d) => d.document.id === documentId) ?? null;

    return NextResponse.json({
      syncedConcepts: grouped.size,
      overview: updatedOverview,
    });
  } catch (error) {
    console.error("Failed to sync quiz results:", error);
    return NextResponse.json(
      { error: "Failed to sync quiz results into knowledge gaps." },
      { status: 500 }
    );
  }
}
