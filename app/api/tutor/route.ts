import { convertToModelMessages, streamText, type UIMessage } from "ai";
import { NextRequest } from "next/server";
import { getAIStatus, getChatModel } from "@/lib/ai";
import { hybridRetrieve } from "@/lib/rag";
import { getConceptById } from "@/lib/store";

function extractLatestUserText(messages: UIMessage[]): string {
  for (let i = messages.length - 1; i >= 0; i--) {
    const msg = messages[i];
    if (msg.role !== "user") continue;
    const textParts = msg.parts
      .filter((p): p is { type: "text"; text: string } => p.type === "text")
      .map((p) => p.text)
      .join(" ")
      .trim();
    if (textParts) return textParts;
  }
  return "";
}

export async function POST(req: NextRequest) {
  const aiStatus = getAIStatus();
  if (!aiStatus.configured) {
    return new Response(
      "AI provider not configured. Add OPENAI_API_KEY or GOOGLE_GENERATIVE_AI_API_KEY to .env.local.",
      { status: 400 }
    );
  }

  const body = (await req.json()) as {
    messages: UIMessage[];
    documentId?: string;
    conceptId?: string;
  };

  const messages = body.messages ?? [];
  const concept = body.conceptId ? await getConceptById(body.conceptId) : null;
  const documentId = body.documentId || concept?.documentId;

  let retrievedContext = "No document selected.";
  if (documentId) {
    const latestQuery = extractLatestUserText(messages);
    const query = [concept?.title, latestQuery].filter(Boolean).join(" — ") || "key concepts";
    const retrieval = await hybridRetrieve({
      documentId,
      query,
      topK: 4,
    });

    if (retrieval.chunks.length > 0) {
      retrievedContext = retrieval.chunks
        .map(
          (c) =>
            `[Page ${c.pageNumber} | ${c.sectionTitle} | Match ${Math.round(
              c.similarity * 100
            )}%]\n${c.content}`
        )
        .join("\n\n---\n\n");
    }
  }

  const gapContext = concept
    ? `
Active Concept: ${concept.title}
Current Status: ${concept.status} (${concept.masteryScore}%)
Identified Missing Points: ${(concept.lastMissingPoints ?? []).join("; ") || "None logged yet"}
Identified Misconceptions: ${(concept.lastMisconceptions ?? []).join("; ") || "None logged yet"}`
    : "";

  const systemPrompt = `You are GapFinder AI's Socratic Remediation Tutor.
Your job is NOT to dump a lecture—it is to close the student's specific knowledge gaps using ONLY their uploaded study material below.

Rules:
1. Ground every explanation and correction strictly in the Retrieved Study Material excerpts. Cite page/section inline like (Page 1 — Section Name).
2. If the student has logged misconceptions or missing points, address those first with a concise intuition bridge, then ask one short check-for-understanding question.
3. If the student asks something not covered in the retrieved excerpts, explicitly tell them it is not in their uploaded notes.
4. Keep replies focused, structured, and under ~180 words unless they ask for a full step-by-step derivation.
${gapContext}

Retrieved Study Material:
${retrievedContext}`;

  const modelMessages = await convertToModelMessages(messages);

  const result = streamText({
    model: getChatModel(),
    system: systemPrompt,
    messages: modelMessages,
  });

  return result.toUIMessageStreamResponse();
}
