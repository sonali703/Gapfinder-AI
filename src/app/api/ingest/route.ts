import { generateObject } from "ai";
import { NextRequest, NextResponse } from "next/server";
import { extractText } from "unpdf";
import { z } from "zod";
import { embedTexts, getAIStatus, getChatModel } from "@/lib/ai";
import { chunkSections, parseTextToSections, type RawSection } from "@/lib/chunking";
import { SAMPLE_MATERIALS } from "@/lib/sample-material";
import { saveIngestedDocument } from "@/lib/store";
import type { ChunkRecord, ConceptNode, DocumentRecord } from "@/lib/types";

const ExtractedConceptsSchema = z.object({
  concepts: z
    .array(
      z.object({
        title: z.string().min(3).max(80),
        summary: z.string().min(10).max(300),
        difficulty: z.enum(["foundational", "intermediate", "advanced"]),
        relatedChunkIds: z.array(z.string()).min(1),
        prerequisites: z
          .array(z.string())
          .max(3)
          .describe("Titles of earlier concepts from this list that should be understood first."),
        diagnosticPrompt: z
          .string()
          .min(15)
          .describe(
            "An open-ended Feynman/mechanism recall question requiring the student to explain how or why, not a yes/no or trivial definition."
          ),
      })
    )
    .min(3)
    .max(8),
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

    let title = "";
    let sourceType: "pdf" | "text" | "sample" = "text";
    let sections: RawSection[] = [];

    const contentType = req.headers.get("content-type") ?? "";

    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      const file = formData.get("file");
      const customTitle = formData.get("title");

      if (!(file instanceof File)) {
        return NextResponse.json({ error: "No file uploaded." }, { status: 400 });
      }

      title =
        (typeof customTitle === "string" && customTitle.trim()) ||
        file.name.replace(/\.(pdf|txt|md)$/i, "");

      if (file.name.toLowerCase().endsWith(".pdf") || file.type === "application/pdf") {
        sourceType = "pdf";
        const bytes = new Uint8Array(await file.arrayBuffer());
        const extracted = await extractText(bytes, { mergePages: false });
        const pages = Array.isArray(extracted.text) ? extracted.text : [String(extracted.text)];
        sections = pages
          .map((pageText, idx) => ({
            pageNumber: idx + 1,
            sectionTitle: `Page ${idx + 1}`,
            text: pageText.trim(),
          }))
          .filter((s) => s.text.length > 0);
      } else {
        sourceType = "text";
        const rawText = await file.text();
        sections = parseTextToSections(rawText);
      }
    } else {
      const body = (await req.json()) as {
        sampleId?: string;
        title?: string;
        content?: string;
      };

      if (body.sampleId) {
        const sample = SAMPLE_MATERIALS.find((s) => s.id === body.sampleId);
        if (!sample) {
          return NextResponse.json({ error: "Sample material not found." }, { status: 404 });
        }
        title = sample.title;
        sourceType = "sample";
        sections = parseTextToSections(sample.content);
      } else {
        title = (body.title ?? "").trim() || "Untitled Study Notes";
        const rawText = (body.content ?? "").trim();
        if (rawText.length < 80) {
          return NextResponse.json(
            { error: "Please provide at least 80 characters of study material." },
            { status: 400 }
          );
        }
        sourceType = "text";
        sections = parseTextToSections(rawText);
      }
    }

    const rawChunks = chunkSections(sections);
    if (rawChunks.length === 0) {
      return NextResponse.json(
        { error: "Could not extract readable text from the provided material." },
        { status: 400 }
      );
    }

    // Cap extreme documents at 60 chunks to keep latency and embedding cost predictable
    const boundedChunks = rawChunks.slice(0, 60);
    const documentId = `doc_${crypto.randomUUID().slice(0, 12)}`;

    // Batch embed chunk text prefixed with section heading for stronger semantic representation
    const embeddings = await embedTexts(
      boundedChunks.map((c) => `${c.sectionTitle}\n\n${c.content}`)
    );

    const chunkRecords: ChunkRecord[] = boundedChunks.map((c, idx) => ({
      id: `${documentId}_ch_${idx}`,
      documentId,
      chunkIndex: c.chunkIndex,
      pageNumber: c.pageNumber,
      sectionTitle: c.sectionTitle,
      content: c.content,
      tokenEstimate: c.tokenEstimate,
      embedding: embeddings[idx],
    }));

    // Build representative context across the document to extract testable concepts
    const sampleStep = Math.max(1, Math.floor(chunkRecords.length / 12));
    const sampledChunks = chunkRecords
      .filter((_, idx) => idx % sampleStep === 0)
      .slice(0, 12);

    const contextBlock = sampledChunks
      .map(
        (c) =>
          `[ChunkID: ${c.id} | Page ${c.pageNumber} | Section: ${c.sectionTitle}]\n${c.content}`
      )
      .join("\n\n---\n\n");

    const { object } = await generateObject({
      model: getChatModel(),
      schema: ExtractedConceptsSchema,
      prompt: `You are an expert cognitive-science curriculum designer.
Analyze the student's uploaded study material below and extract 4 to 7 high-value core concepts that an exam would test.

Rules:
- Ground every concept strictly in the provided chunks.
- Reference valid ChunkIDs from the excerpts in relatedChunkIds.
- Set prerequisites to titles of foundational/earlier concepts in your list that this concept depends on (empty array for root foundational concepts).
- Write each diagnosticPrompt as an open-ended "explain how/why" or cause-and-effect question (Feynman technique) that exposes misconceptions or missing mechanisms—not a trivial multiple-choice or single-word recall question.

Study Material ("${title}"):
${contextBlock}`,
    });

    const validChunkIds = new Set(chunkRecords.map((c) => c.id));
    const now = new Date().toISOString();

    const concepts: ConceptNode[] = object.concepts.map((c, idx) => ({
      id: `${documentId}_concept_${idx}`,
      documentId,
      title: c.title,
      summary: c.summary,
      difficulty: c.difficulty,
      relatedChunkIds: c.relatedChunkIds.filter((id) => validChunkIds.has(id)),
      prerequisites: c.prerequisites,
      diagnosticPrompt: c.diagnosticPrompt,
      status: "untested",
      masteryScore: 0,
      attemptsCount: 0,
      updatedAt: now,
    }));

    const documentRecord: DocumentRecord = {
      id: documentId,
      title,
      sourceType,
      chunkCount: chunkRecords.length,
      createdAt: now,
    };

    await saveIngestedDocument({
      document: documentRecord,
      chunks: chunkRecords,
      concepts,
    });

    return NextResponse.json({
      document: documentRecord,
      concepts,
      chunkCount: chunkRecords.length,
    });
  } catch (error) {
    console.error("Ingest error:", error);
    const message = error instanceof Error ? error.message : "Failed to ingest study material.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
