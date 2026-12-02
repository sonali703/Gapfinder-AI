import { generateObject } from "ai";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAIStatus, getChatModel } from "@/lib/ai";
import { hybridRetrieve } from "@/lib/rag";
import { getConceptById, updateConceptEvaluation } from "@/lib/store";
import type { EvaluationResult } from "@/lib/types";

const EvaluateRequestSchema = z.object({
  conceptId: z.string().min(1),
  studentAnswer: z.string().min(5, "Write at least a short explanation to evaluate."),
});

const GapAssessmentSchema = z.object({
  status: z
    .enum(["mastered", "omission", "misconception", "surface"])
    .describe(
      "mastered: accurate & mechanistic; omission: mostly right but missed key steps/conditions; misconception: contradicts source material; surface: vague buzzwords without explaining how/why."
    ),
  masteryScore: z.number().min(0).max(100),
  summaryFeedback: z.string().min(10).max(500),
  strengths: z.array(z.string()).max(4),
  missingPoints: z.array(z.string()).max(5),
  misconceptions: z.array(z.string()).max(4),
  followUpQuestion: z.string().min(10).max(260),
  citedChunkIds: z.array(z.string()),
});

export async function POST(req: NextRequest) {
  try {
    const aiStatus = getAIStatus();
    if (!aiStatus.configured) {
      return NextResponse.json(
        {
          error:
            "AI provider not configured. Add OPENAI_API_KEY or GOOGLE_GENERATIVE_AI_API_KEY to .env.local.",
        },
        { status: 400 }
      );
    }

    const parsed = EvaluateRequestSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid evaluation payload." },
        { status: 400 }
      );
    }

    const { conceptId, studentAnswer } = parsed.data;
    const concept = await getConceptById(conceptId);
    if (!concept) {
      return NextResponse.json({ error: "Concept not found." }, { status: 404 });
    }

    // Retrieve ground-truth chunks using BOTH the concept prompt and the student's own claims
    const retrievalQuery = `${concept.title}\n${concept.diagnosticPrompt}\nStudent answer: ${studentAnswer}`;
    const retrieval = await hybridRetrieve({
      documentId: concept.documentId,
      query: retrievalQuery,
      topK: 4,
    });

    if (retrieval.chunks.length === 0) {
      return NextResponse.json(
        { error: "No source chunks found for this document." },
        { status: 404 }
      );
    }

    const groundTruthContext = retrieval.chunks
      .map(
        (c) =>
          `[ChunkID: ${c.id} | Page ${c.pageNumber} | Section: ${c.sectionTitle} | Similarity: ${c.similarity.toFixed(
            2
          )}]\n${c.content}`
      )
      .join("\n\n---\n\n");

    const { object } = await generateObject({
      model: getChatModel(),
      schema: GapAssessmentSchema,
      prompt: `You are GapFinder AI, a strict but encouraging exam-prep diagnostic evaluator.
Evaluate the student's explanation STRICTLY against the retrieved excerpts from their own study material. Do not invent facts outside the retrieved excerpts when citing missing points.

Concept: ${concept.title}
Diagnostic Prompt: ${concept.diagnosticPrompt}

Retrieved Ground-Truth Excerpts:
${groundTruthContext}

Student's Answer:
"""
${studentAnswer}
"""

Classification Rubric:
- "mastered" (80-100): Correctly explains the core mechanism, causal relationships, and edge conditions from the excerpts.
- "omission" (45-79): Core intuition is right, but omits specific steps, formulas, conditions, or exceptions stated in the excerpts.
- "surface" (25-55): Uses correct terminology/buzzwords without explaining the underlying mechanism or causal link.
- "misconception" (0-60): Explicitly states something that contradicts the retrieved excerpts.

Return specific, actionable missingPoints and misconceptions grounded in the ChunkIDs you cite.`,
    });

    const citedIdsSet = new Set(object.citedChunkIds);
    const matchedCitations = retrieval.citations.filter((c) => citedIdsSet.has(c.chunkId));
    const finalCitations =
      matchedCitations.length > 0 ? matchedCitations : retrieval.citations.slice(0, 2);

    const updatedConcept = await updateConceptEvaluation({
      conceptId: concept.id,
      status: object.status,
      masteryScore: object.masteryScore,
      feedback: object.summaryFeedback,
      misconceptions: object.misconceptions,
      missingPoints: object.missingPoints,
      citations: finalCitations,
    });

    const result: EvaluationResult = {
      conceptId: concept.id,
      status: object.status,
      masteryScore: Math.round(object.masteryScore),
      summaryFeedback: object.summaryFeedback,
      strengths: object.strengths,
      missingPoints: object.missingPoints,
      misconceptions: object.misconceptions,
      followUpQuestion: object.followUpQuestion,
      citations: finalCitations,
      retrievalTelemetry: retrieval.telemetry,
    };

    return NextResponse.json({
      evaluation: result,
      concept: updatedConcept,
    });
  } catch (error) {
    console.error("Evaluation error:", error);
    const message = error instanceof Error ? error.message : "Failed to evaluate answer.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
