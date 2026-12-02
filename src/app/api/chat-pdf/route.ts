import { generateText } from "ai";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAIStatus, getChatModel } from "@/lib/ai";
import { hybridRetrieve } from "@/lib/rag";

const ChatPdfSchema = z.object({
  documentId: z.string().min(1),
  question: z.string().min(2),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string(),
      })
    )
    .optional(),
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

    const parsed = ChatPdfSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Please enter a valid question." },
        { status: 400 }
      );
    }

    const { documentId, question, history = [] } = parsed.data;

    const retrieval = await hybridRetrieve({
      documentId,
      query: question,
      topK: 4,
    });

    if (retrieval.chunks.length === 0) {
      return NextResponse.json(
        {
          answer:
            "I could not find any indexed excerpts for this study material yet.",
          citations: [],
          telemetry: retrieval.telemetry,
        },
        { status: 200 }
      );
    }

    const excerpts = retrieval.chunks
      .map(
        (c, i) =>
          `[Source ${i + 1} | Page ${c.pageNumber} | Section: ${c.sectionTitle} | Match: ${Math.round(
            c.similarity * 100
          )}%]\n${c.content}`
      )
      .join("\n\n---\n\n");

    const recentHistory = history
      .slice(-4)
      .map((h) => `${h.role === "user" ? "Student" : "Assistant"}: ${h.content}`)
      .join("\n");

    const { text } = await generateText({
      model: getChatModel(),
      system: `You are GapFinder AI's Study Document Assistant.
Answer the student's question strictly using the Retrieved Excerpts below.
Rules:
1. Cite sources inline like (Page 2 — Section Name).
2. If the retrieved excerpts do not contain the answer, clearly say that it is not covered in the uploaded notes.
3. Be concise, structured, and exam-focused.`,
      prompt: `${recentHistory ? `Recent Conversation:\n${recentHistory}\n\n` : ""}Retrieved Excerpts:\n${excerpts}\n\nStudent Question: ${question}`,
    });

    return NextResponse.json({
      answer: text,
      citations: retrieval.citations,
      confidence: retrieval.telemetry.confidence,
      telemetry: retrieval.telemetry,
    });
  } catch (error) {
    console.error("Chat with PDF error:", error);
    const message =
      error instanceof Error ? error.message : "Failed to answer from PDF.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
