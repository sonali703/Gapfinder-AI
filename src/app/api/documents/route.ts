import { NextRequest, NextResponse } from "next/server";
import { deleteDocument, getDocumentChunks, listDocuments } from "@/lib/store";

export async function GET(req: NextRequest) {
  try {
    const id = req.nextUrl.searchParams.get("id");
    const documents = await listDocuments();

    if (id) {
      const overview = documents.find((d) => d.document.id === id);
      if (!overview) {
        return NextResponse.json({ error: "Document not found." }, { status: 404 });
      }
      const chunks = await getDocumentChunks(id);
      return NextResponse.json({
        document: overview.document,
        chunks,
      });
    }

    return NextResponse.json({ documents });
  } catch (error) {
    console.error("Failed to list documents:", error);
    return NextResponse.json(
      { error: "Failed to load documents." },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const id = req.nextUrl.searchParams.get("id");
    if (!id) {
      return NextResponse.json({ error: "Missing document id." }, { status: 400 });
    }
    await deleteDocument(id);
    return NextResponse.json({ deleted: true, id });
  } catch (error) {
    console.error("Failed to delete document:", error);
    return NextResponse.json(
      { error: "Failed to delete document." },
      { status: 500 }
    );
  }
}
