import { generateObject } from "ai";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAIStatus, getChatModel } from "@/lib/ai";
import { hybridRetrieve } from "@/lib/rag";
import { getDocumentChunks, listDocuments } from "@/lib/store";

const StudyKitRequestSchema = z.object({
  documentId: z.string().min(1),
  mode: z.enum(["quiz", "flashcards", "exam", "planner", "syllabus", "strategy"]),
  syllabusText: z.string().optional(),
});

const QuizSchema = z.object({
  questions: z
    .array(
      z.object({
        question: z.string().min(10),
        options: z.array(z.string()).length(4),
        correctIndex: z.number().int().min(0).max(3),
        explanation: z.string().min(10),
        conceptTitle: z.string(),
        difficulty: z.enum(["foundational", "intermediate", "advanced"]),
        pageNumber: z.number().int().min(1),
        sectionTitle: z.string(),
      })
    )
    .min(4)
    .max(9),
});

const FlashcardsSchema = z.object({
  flashcards: z
    .array(
      z.object({
        front: z.string().min(6),
        back: z.string().min(10),
        hint: z.string().min(4),
        conceptTitle: z.string(),
        pageNumber: z.number().int().min(1),
        sectionTitle: z.string(),
      })
    )
    .min(5)
    .max(10),
});

const PlannerSchema = z.object({
  summaryStrategy: z.string().min(15),
  days: z
    .array(
      z.object({
        day: z.string(),
        focusConcept: z.string(),
        priority: z.enum(["high", "medium", "maintenance"]),
        durationMinutes: z.number().int().min(15).max(120),
        recommendedMode: z.enum([
          "Feynman Diagnostic",
          "Flashcards",
          "Quiz & Mock Exam",
          "Socratic Tutor",
        ]),
        tasks: z.array(z.string()).min(2).max(4),
      })
    )
    .min(4)
    .max(7),
});

const SyllabusSchema = z.object({
  overallCoveragePercent: z.number().min(0).max(100),
  summary: z.string().min(15),
  items: z
    .array(
      z.object({
        topic: z.string(),
        status: z.enum(["covered", "partial", "missing"]),
        coverageScore: z.number().min(0).max(100),
        matchedPage: z.number().int().min(1).optional(),
        matchedSection: z.string().optional(),
        note: z.string().min(8),
      })
    )
    .min(1)
    .max(10),
});

const StrategySchema = z.object({
  readinessVerdict: z.string().min(15),
  targetScoreGain: z.string().min(5),
  topFocusTopics: z
    .array(
      z.object({
        conceptTitle: z.string(),
        whyItMatters: z.string(),
        action: z.string(),
      })
    )
    .min(2)
    .max(4),
  mistakeAvoidanceRules: z.array(z.string()).min(2).max(5),
  examDayTimePlan: z.array(z.string()).min(3).max(5),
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

    const parsed = StudyKitRequestSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid study-kit request." }, { status: 400 });
    }

    const { documentId, mode, syllabusText } = parsed.data;
    const [allDocs, allChunks] = await Promise.all([
      listDocuments(),
      getDocumentChunks(documentId),
    ]);

    const overview = allDocs.find((d) => d.document.id === documentId);
    if (!overview) {
      return NextResponse.json({ error: "Study deck not found." }, { status: 404 });
    }

    if (mode === "syllabus") {
      const rawTopics = (syllabusText ?? "")
        .split(/\r?\n|;|•/)
        .map((t) => t.replace(/^[-*\d.)\s]+/, "").trim())
        .filter((t) => t.length >= 3)
        .slice(0, 8);

      const topicsToCheck =
        rawTopics.length > 0
          ? rawTopics
          : overview.concepts.map((c) => c.title).slice(0, 8);

      const topicMatches = await Promise.all(
        topicsToCheck.map(async (topic) => {
          const ret = await hybridRetrieve({ documentId, query: topic, topK: 2 });
          const best = ret.chunks[0];
          return {
            topic,
            topSimilarity: ret.telemetry.topSimilarity,
            bestPage: best?.pageNumber,
            bestSection: best?.sectionTitle,
            excerpt: best ? best.content.slice(0, 320) : "No matching content found.",
          };
        })
      );

      const matchSummary = topicMatches
        .map(
          (m, idx) =>
            `${idx + 1}. Syllabus Topic: "${m.topic}"\n   Top Retrieval Similarity: ${Math.round(
              m.topSimilarity * 100
            )}% | Page: ${m.bestPage ?? "N/A"} | Section: ${m.bestSection ?? "N/A"}\n   Retrieved Excerpt: ${m.excerpt}`
        )
        .join("\n\n");

      const { object } = await generateObject({
        model: getChatModel(),
        schema: SyllabusSchema,
        prompt: `You are evaluating how thoroughly a student's uploaded study notes ("${overview.document.title}") cover their exam syllabus topics based strictly on the Hybrid RAG retrieval evidence below.

Syllabus Topics & Retrieved Note Evidence:
${matchSummary}

Rules:
- Mark "covered" (75-100) when the retrieved excerpt directly explains the topic.
- Mark "partial" (35-74) when mentioned briefly or missing mechanisms.
- Mark "missing" (0-34) when the retrieved excerpt does not cover that topic.
- Set overallCoveragePercent as the realistic average coverage across all topics.`,
      });

      return NextResponse.json({ mode, syllabus: object });
    }

    if (mode === "strategy") {
      const conceptProfile = overview.concepts
        .map(
          (c) =>
            `- ${c.title} | Difficulty: ${c.difficulty} | Status: ${c.status} | Mastery: ${c.masteryScore}% | Misconceptions: ${(c.lastMisconceptions ?? []).join("; ") || "none"} | Missing: ${(c.lastMissingPoints ?? []).join("; ") || "none"}`
        )
        .join("\n");

      const { object } = await generateObject({
        model: getChatModel(),
        schema: StrategySchema,
        prompt: `You are an elite exam strategist analyzing a student's RAG diagnostic profile for "${overview.document.title}".

Current Readiness: ${overview.stats.averageMastery}%
Mastered: ${overview.stats.mastered}/${overview.stats.totalConcepts} | Misconceptions: ${overview.stats.misconception} | Blind Spots: ${overview.stats.omission} | Surface: ${overview.stats.surface} | Untested: ${overview.stats.untested}

Concept Profile:
${conceptProfile}

Generate a concrete Personalized Exam Strategy:
- readinessVerdict: Honest 1-2 sentence assessment of exam readiness right now.
- targetScoreGain: Realistic potential score boost if weak gaps are fixed (e.g., "+18–25% projected exam score").
- topFocusTopics: 2-4 highest-ROI topics to fix first, why each matters on exams, and exact corrective action.
- mistakeAvoidanceRules: Specific traps based on their logged misconceptions/omissions.
- examDayTimePlan: Practical exam-day pacing and answer verification steps.`,
      });

      return NextResponse.json({ mode, strategy: object });
    }

    if (mode === "planner") {
      const conceptProfile = overview.concepts
        .map(
          (c) =>
            `- ${c.title} | Difficulty: ${c.difficulty} | Status: ${c.status} | Mastery: ${c.masteryScore}% | Misconceptions: ${(c.lastMisconceptions ?? []).join("; ") || "none"} | Missing: ${(c.lastMissingPoints ?? []).join("; ") || "none"}`
        )
        .join("\n");

      const { object } = await generateObject({
        model: getChatModel(),
        schema: PlannerSchema,
        prompt: `You are an adaptive study coach. Create a personalized 5-day exam preparation timetable for "${overview.document.title}".

Student's Current Concept Mastery Profile:
${conceptProfile}

Rules:
- Put concepts with status "misconception", "omission", or "surface" on Day 1–3 as "high" priority.
- Put "untested" concepts in mid-week diagnostics, and "mastered" concepts in "maintenance" review on Day 5.
- Give concrete, actionable tasks per day grounded in the concept titles.`,
      });

      return NextResponse.json({ mode, planner: object });
    }

    // For quiz, flashcards, and exam: retrieve chunks prioritizing weak, forgotten, & untested concepts
    const weakConcepts = [...overview.concepts]
      .filter((c) => c.status !== "mastered" || c.srsState === "forgotten")
      .sort((a, b) => a.masteryScore - b.masteryScore)
      .slice(0, 5);
    const focusQuery =
      weakConcepts.map((c) => c.title).join(" ") ||
      overview.concepts.map((c) => c.title).join(" ") ||
      overview.document.title;

    const retrieval = await hybridRetrieve({
      documentId,
      query: focusQuery,
      topK: 6,
    });

    const contextChunks =
      retrieval.chunks.length > 0
        ? retrieval.chunks
        : allChunks.slice(0, 6).map((c) => ({
            id: c.id,
            pageNumber: c.pageNumber,
            sectionTitle: c.sectionTitle,
            content: c.content,
          }));

    const contextText = contextChunks
      .map(
        (c) => `[Page ${c.pageNumber} | Section: ${c.sectionTitle}]\n${c.content}`
      )
      .join("\n\n---\n\n");

    if (mode === "flashcards") {
      const { object } = await generateObject({
        model: getChatModel(),
        schema: FlashcardsSchema,
        prompt: `Create 6 to 8 high-yield active-recall flashcards strictly grounded in the retrieved study material below for "${overview.document.title}".

Prioritize concepts the student is weak or untested on: ${focusQuery}

Rules:
- Front: A crisp mechanism question, contrast, or edge-case prompt.
- Back: Accurate, concise answer strictly from the excerpts.
- Hint: A 1-line memory cue without giving away the answer.
- Set pageNumber and sectionTitle accurately from the excerpts.

Study Material Excerpts:
${contextText}`,
      });

      const flashcards = object.flashcards.map((f, idx) => ({
        id: `fc_${documentId}_${idx}`,
        ...f,
      }));

      return NextResponse.json({ mode, flashcards });
    }

    const isExam = mode === "exam";
    const questionCount = isExam ? 9 : 5;
    const startingDifficulty: "foundational" | "intermediate" | "advanced" =
      overview.stats.averageMastery < 45
        ? "foundational"
        : overview.stats.averageMastery < 75
          ? "intermediate"
          : "advanced";

    const { object } = await generateObject({
      model: getChatModel(),
      schema: QuizSchema,
      prompt: `Generate ${questionCount} multiple-choice questions strictly grounded in the retrieved study material excerpts below for "${overview.document.title}".

Weak / Priority Concepts to Target: ${focusQuery}

Rules:
${
  isExam
    ? `- Generate an ADAPTIVE EXAM POOL of 9 questions: 3 "foundational", 3 "intermediate", and 3 "advanced" so the exam engine can step difficulty up or down dynamically.`
    : `- Tag each question accurately with difficulty: "foundational", "intermediate", or "advanced".`
}
- Focus heavily on the Weak / Priority Concepts above so the student tests their actual gaps.
- Each question must have exactly 4 plausible options and 1 unambiguous correctIndex (0–3).
- explanation must cite why the right answer works and why key distractors are wrong based on the excerpts.
- Set pageNumber and sectionTitle accurately from the excerpts.

Study Material Excerpts:
${contextText}`,
    });

    const questions = object.questions.map((q, idx) => ({
      id: `q_${documentId}_${mode}_${idx}`,
      ...q,
    }));

    return NextResponse.json({
      mode,
      durationMinutes: isExam ? 8 : undefined,
      examQuestionLimit: isExam ? 6 : undefined,
      startingDifficulty: isExam ? startingDifficulty : undefined,
      positiveMarks: isExam ? 4 : undefined,
      negativeMarks: isExam ? 1 : undefined,
      questions,
    });
  } catch (error) {
    console.error("Study kit error:", error);
    const message =
      error instanceof Error ? error.message : "Failed to generate study kit.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
