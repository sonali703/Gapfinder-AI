import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { listDocuments, recordConceptSrsReview } from "@/lib/store";

const SrsReviewSchema = z.object({
  conceptId: z.string().min(1),
  outcome: z.enum(["remembered", "forgotten"]),
});

export async function POST(req: NextRequest) {
  try {
    const parsed = SrsReviewSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid SRS review payload." }, { status: 400 });
    }

    const updated = await recordConceptSrsReview(
      parsed.data.conceptId,
      parsed.data.outcome
    );
    if (!updated) {
      return NextResponse.json({ error: "Concept not found." }, { status: 404 });
    }

    const allDocs = await listDocuments();
    const overview = allDocs.find((d) => d.document.id === updated.documentId) ?? null;

    return NextResponse.json({ concept: updated, overview });
  } catch (error) {
    console.error("SRS review error:", error);
    return NextResponse.json(
      { error: "Failed to update spaced repetition schedule." },
      { status: 500 }
    );
  }
}
