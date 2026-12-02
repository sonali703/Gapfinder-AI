import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { Pool } from "pg";
import { computeNextSrsSchedule, cosineSimilarity } from "./chunking";
import type {
  ChunkRecord,
  CitationSnippet,
  ConceptNode,
  DocumentOverview,
  DocumentRecord,
} from "./types";

export type StorageBackend = "pgvector" | "local";

export function getStorageBackend(): StorageBackend {
  return process.env.DATABASE_URL?.trim() ? "pgvector" : "local";
}

// ---------- Postgres + pgvector backend ----------

let pool: Pool | null = null;
let schemaReadyPromise: Promise<void> | null = null;

function getPool(): Pool {
  if (!pool) {
    const connectionString = process.env.DATABASE_URL?.trim();
    if (!connectionString) {
      throw new Error("DATABASE_URL is not configured.");
    }
    pool = new Pool({
      connectionString,
      ssl:
        connectionString.includes("localhost") || connectionString.includes("127.0.0.1")
          ? undefined
          : { rejectUnauthorized: false },
    });
  }
  return pool;
}

async function ensurePgSchema(): Promise<void> {
  if (schemaReadyPromise) return schemaReadyPromise;
  schemaReadyPromise = (async () => {
    const db = getPool();
    await db.query(`CREATE EXTENSION IF NOT EXISTS vector;`);
    await db.query(`
      CREATE TABLE IF NOT EXISTS documents (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        source_type TEXT NOT NULL,
        chunk_count INT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);
    await db.query(`
      CREATE TABLE IF NOT EXISTS chunks (
        id TEXT PRIMARY KEY,
        document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
        chunk_index INT NOT NULL,
        page_number INT NOT NULL,
        section_title TEXT NOT NULL,
        content TEXT NOT NULL,
        token_estimate INT NOT NULL,
        embedding vector NOT NULL
      );
    `);
    await db.query(`
      CREATE INDEX IF NOT EXISTS idx_chunks_doc_id ON chunks(document_id);
    `);
    await db.query(`
      CREATE TABLE IF NOT EXISTS concepts (
        id TEXT PRIMARY KEY,
        document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
        title TEXT NOT NULL,
        summary TEXT NOT NULL,
        difficulty TEXT NOT NULL,
        related_chunk_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
        prerequisites JSONB NOT NULL DEFAULT '[]'::jsonb,
        diagnostic_prompt TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'untested',
        mastery_score INT NOT NULL DEFAULT 0,
        attempts_count INT NOT NULL DEFAULT 0,
        last_feedback TEXT,
        last_misconceptions JSONB DEFAULT '[]'::jsonb,
        last_missing_points JSONB DEFAULT '[]'::jsonb,
        last_citations JSONB DEFAULT '[]'::jsonb,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);
    await db.query(`
      CREATE INDEX IF NOT EXISTS idx_concepts_doc_id ON concepts(document_id);
    `);
    await db.query(`
      ALTER TABLE concepts ADD COLUMN IF NOT EXISTS prerequisites JSONB NOT NULL DEFAULT '[]'::jsonb;
    `);
    await db.query(`
      ALTER TABLE concepts ADD COLUMN IF NOT EXISTS srs_data JSONB NOT NULL DEFAULT '{}'::jsonb;
    `);
  })();
  return schemaReadyPromise;
}

function toPgVectorLiteral(vec: number[]): string {
  return `[${vec.join(",")}]`;
}

// ---------- Local JSON fallback backend ----------

interface LocalStoreData {
  documents: DocumentRecord[];
  chunks: ChunkRecord[];
  concepts: ConceptNode[];
}

function getLocalStorePath(): string {
  // Vercel serverless filesystem is read-only outside /tmp
  if (process.env.VERCEL) {
    return path.join(os.tmpdir(), "gapfinder-store.json");
  }
  return path.join(process.cwd(), ".data", "gapfinder.json");
}

async function readLocalStore(): Promise<LocalStoreData> {
  const filePath = getLocalStorePath();
  try {
    const raw = await fs.readFile(filePath, "utf8");
    const parsed = JSON.parse(raw) as Partial<LocalStoreData>;
    return {
      documents: parsed.documents ?? [],
      chunks: parsed.chunks ?? [],
      concepts: parsed.concepts ?? [],
    };
  } catch {
    return { documents: [], chunks: [], concepts: [] };
  }
}

async function writeLocalStore(data: LocalStoreData): Promise<void> {
  const filePath = getLocalStorePath();
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, JSON.stringify(data), "utf8");
}

// ---------- Unified Store API ----------

export async function saveIngestedDocument(params: {
  document: DocumentRecord;
  chunks: ChunkRecord[];
  concepts: ConceptNode[];
}): Promise<void> {
  const { document, chunks, concepts } = params;

  if (getStorageBackend() === "pgvector") {
    await ensurePgSchema();
    const db = getPool();
    const client = await db.connect();
    try {
      await client.query("BEGIN");
      await client.query(
        `INSERT INTO documents (id, title, source_type, chunk_count, created_at)
         VALUES ($1, $2, $3, $4, $5)`,
        [document.id, document.title, document.sourceType, document.chunkCount, document.createdAt]
      );

      for (const ch of chunks) {
        await client.query(
          `INSERT INTO chunks (id, document_id, chunk_index, page_number, section_title, content, token_estimate, embedding)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8::vector)`,
          [
            ch.id,
            ch.documentId,
            ch.chunkIndex,
            ch.pageNumber,
            ch.sectionTitle,
            ch.content,
            ch.tokenEstimate,
            toPgVectorLiteral(ch.embedding),
          ]
        );
      }

      for (const c of concepts) {
        await client.query(
          `INSERT INTO concepts (id, document_id, title, summary, difficulty, related_chunk_ids, prerequisites, diagnostic_prompt, status, mastery_score, attempts_count, updated_at)
           VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb, $8, $9, $10, $11, $12)`,
          [
            c.id,
            c.documentId,
            c.title,
            c.summary,
            c.difficulty,
            JSON.stringify(c.relatedChunkIds),
            JSON.stringify(c.prerequisites ?? []),
            c.diagnosticPrompt,
            c.status,
            c.masteryScore,
            c.attemptsCount,
            c.updatedAt,
          ]
        );
      }

      await client.query("COMMIT");
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
    return;
  }

  const store = await readLocalStore();
  store.documents.unshift(document);
  store.chunks.push(...chunks);
  store.concepts.push(...concepts);
  await writeLocalStore(store);
}

export async function listDocuments(): Promise<DocumentOverview[]> {
  if (getStorageBackend() === "pgvector") {
    await ensurePgSchema();
    const db = getPool();
    const docsRes = await db.query(
      `SELECT id, title, source_type, chunk_count, created_at FROM documents ORDER BY created_at DESC`
    );
    const conceptsRes = await db.query(
      `SELECT id, document_id, title, summary, difficulty, related_chunk_ids, prerequisites, srs_data, diagnostic_prompt,
              status, mastery_score, attempts_count, last_feedback, last_misconceptions,
              last_missing_points, last_citations, updated_at
       FROM concepts ORDER BY updated_at ASC`
    );

    const conceptsByDoc = new Map<string, ConceptNode[]>();
    for (const row of conceptsRes.rows) {
      const srs = (row.srs_data ?? {}) as Partial<ConceptNode>;
      const node: ConceptNode = {
        id: row.id,
        documentId: row.document_id,
        title: row.title,
        summary: row.summary,
        difficulty: row.difficulty,
        relatedChunkIds: row.related_chunk_ids ?? [],
        prerequisites: row.prerequisites ?? [],
        srsIntervalDays: srs.srsIntervalDays,
        nextReviewAt: srs.nextReviewAt,
        srsState: srs.srsState,
        rememberedCount: srs.rememberedCount,
        forgottenCount: srs.forgottenCount,
        diagnosticPrompt: row.diagnostic_prompt,
        status: row.status,
        masteryScore: Number(row.mastery_score ?? 0),
        attemptsCount: Number(row.attempts_count ?? 0),
        lastFeedback: row.last_feedback ?? undefined,
        lastMisconceptions: row.last_misconceptions ?? undefined,
        lastMissingPoints: row.last_missing_points ?? undefined,
        lastCitations: row.last_citations ?? undefined,
        updatedAt: new Date(row.updated_at).toISOString(),
      };
      const arr = conceptsByDoc.get(node.documentId) ?? [];
      arr.push(node);
      conceptsByDoc.set(node.documentId, arr);
    }

    return docsRes.rows.map((row) => {
      const doc: DocumentRecord = {
        id: row.id,
        title: row.title,
        sourceType: row.source_type,
        chunkCount: Number(row.chunk_count),
        createdAt: new Date(row.created_at).toISOString(),
      };
      const docConcepts = conceptsByDoc.get(doc.id) ?? [];
      return buildDocumentOverview(doc, docConcepts);
    });
  }

  const store = await readLocalStore();
  return store.documents.map((doc) => {
    const docConcepts = store.concepts.filter((c) => c.documentId === doc.id);
    return buildDocumentOverview(doc, docConcepts);
  });
}

export async function getConceptById(conceptId: string): Promise<ConceptNode | null> {
  if (getStorageBackend() === "pgvector") {
    await ensurePgSchema();
    const db = getPool();
    const res = await db.query(
      `SELECT id, document_id, title, summary, difficulty, related_chunk_ids, prerequisites, srs_data, diagnostic_prompt,
              status, mastery_score, attempts_count, last_feedback, last_misconceptions,
              last_missing_points, last_citations, updated_at
       FROM concepts WHERE id = $1 LIMIT 1`,
      [conceptId]
    );
    const row = res.rows[0];
    if (!row) return null;
    const srs = (row.srs_data ?? {}) as Partial<ConceptNode>;
    return {
      id: row.id,
      documentId: row.document_id,
      title: row.title,
      summary: row.summary,
      difficulty: row.difficulty,
      relatedChunkIds: row.related_chunk_ids ?? [],
      prerequisites: row.prerequisites ?? [],
      srsIntervalDays: srs.srsIntervalDays,
      nextReviewAt: srs.nextReviewAt,
      srsState: srs.srsState,
      rememberedCount: srs.rememberedCount,
      forgottenCount: srs.forgottenCount,
      diagnosticPrompt: row.diagnostic_prompt,
      status: row.status,
      masteryScore: Number(row.mastery_score ?? 0),
      attemptsCount: Number(row.attempts_count ?? 0),
      lastFeedback: row.last_feedback ?? undefined,
      lastMisconceptions: row.last_misconceptions ?? undefined,
      lastMissingPoints: row.last_missing_points ?? undefined,
      lastCitations: row.last_citations ?? undefined,
      updatedAt: new Date(row.updated_at).toISOString(),
    };
  }

  const store = await readLocalStore();
  return store.concepts.find((c) => c.id === conceptId) ?? null;
}

export async function updateConceptEvaluation(params: {
  conceptId: string;
  status: ConceptNode["status"];
  masteryScore: number;
  feedback: string;
  misconceptions: string[];
  missingPoints: string[];
  citations: CitationSnippet[];
}): Promise<ConceptNode | null> {
  const now = new Date().toISOString();
  const existing = await getConceptById(params.conceptId);
  const outcome: "remembered" | "forgotten" =
    params.status === "mastered" || params.masteryScore >= 80 ? "remembered" : "forgotten";
  const nextSrs = computeNextSrsSchedule({
    currentIntervalDays: existing?.srsIntervalDays,
    outcome,
    rememberedCount: existing?.rememberedCount,
    forgottenCount: existing?.forgottenCount,
  });

  if (getStorageBackend() === "pgvector") {
    await ensurePgSchema();
    const db = getPool();
    const res = await db.query(
      `UPDATE concepts
       SET status = $2,
           mastery_score = $3,
           attempts_count = attempts_count + 1,
           last_feedback = $4,
           last_misconceptions = $5::jsonb,
           last_missing_points = $6::jsonb,
           last_citations = $7::jsonb,
           srs_data = $8::jsonb,
           updated_at = $9
       WHERE id = $1
       RETURNING *`,
      [
        params.conceptId,
        params.status,
        Math.round(params.masteryScore),
        params.feedback,
        JSON.stringify(params.misconceptions),
        JSON.stringify(params.missingPoints),
        JSON.stringify(params.citations),
        JSON.stringify(nextSrs),
        now,
      ]
    );
    const row = res.rows[0];
    if (!row) return null;
    return {
      id: row.id,
      documentId: row.document_id,
      title: row.title,
      summary: row.summary,
      difficulty: row.difficulty,
      relatedChunkIds: row.related_chunk_ids ?? [],
      prerequisites: row.prerequisites ?? [],
      diagnosticPrompt: row.diagnostic_prompt,
      status: row.status,
      masteryScore: Number(row.mastery_score ?? 0),
      attemptsCount: Number(row.attempts_count ?? 0),
      lastFeedback: row.last_feedback ?? undefined,
      lastMisconceptions: row.last_misconceptions ?? undefined,
      lastMissingPoints: row.last_missing_points ?? undefined,
      lastCitations: row.last_citations ?? undefined,
      ...nextSrs,
      updatedAt: new Date(row.updated_at).toISOString(),
    };
  }

  const store = await readLocalStore();
  const target = store.concepts.find((c) => c.id === params.conceptId);
  if (!target) return null;
  target.status = params.status;
  target.masteryScore = Math.round(params.masteryScore);
  target.attemptsCount += 1;
  target.lastFeedback = params.feedback;
  target.lastMisconceptions = params.misconceptions;
  target.lastMissingPoints = params.missingPoints;
  target.lastCitations = params.citations;
  target.srsIntervalDays = nextSrs.srsIntervalDays;
  target.nextReviewAt = nextSrs.nextReviewAt;
  target.srsState = nextSrs.srsState;
  target.rememberedCount = nextSrs.rememberedCount;
  target.forgottenCount = nextSrs.forgottenCount;
  target.updatedAt = now;
  await writeLocalStore(store);
  return target;
}

export async function recordConceptSrsReview(
  conceptId: string,
  outcome: "remembered" | "forgotten"
): Promise<ConceptNode | null> {
  const existing = await getConceptById(conceptId);
  if (!existing) return null;

  const nextSrs = computeNextSrsSchedule({
    currentIntervalDays: existing.srsIntervalDays,
    outcome,
    rememberedCount: existing.rememberedCount,
    forgottenCount: existing.forgottenCount,
  });
  const now = new Date().toISOString();

  if (getStorageBackend() === "pgvector") {
    await ensurePgSchema();
    const db = getPool();
    const res = await db.query(
      `UPDATE concepts SET srs_data = $2::jsonb, updated_at = $3 WHERE id = $1 RETURNING *`,
      [conceptId, JSON.stringify(nextSrs), now]
    );
    const row = res.rows[0];
    if (!row) return null;
    return {
      ...existing,
      ...nextSrs,
      updatedAt: new Date(row.updated_at).toISOString(),
    };
  }

  const store = await readLocalStore();
  const target = store.concepts.find((c) => c.id === conceptId);
  if (!target) return null;
  target.srsIntervalDays = nextSrs.srsIntervalDays;
  target.nextReviewAt = nextSrs.nextReviewAt;
  target.srsState = nextSrs.srsState;
  target.rememberedCount = nextSrs.rememberedCount;
  target.forgottenCount = nextSrs.forgottenCount;
  target.updatedAt = now;
  await writeLocalStore(store);
  return target;
}

export async function getDocumentChunks(
  documentId: string
): Promise<Omit<ChunkRecord, "embedding">[]> {
  if (getStorageBackend() === "pgvector") {
    await ensurePgSchema();
    const db = getPool();
    const res = await db.query(
      `SELECT id, document_id, chunk_index, page_number, section_title, content, token_estimate
       FROM chunks WHERE document_id = $1 ORDER BY chunk_index ASC`,
      [documentId]
    );
    return res.rows.map((row) => ({
      id: row.id,
      documentId: row.document_id,
      chunkIndex: Number(row.chunk_index),
      pageNumber: Number(row.page_number),
      sectionTitle: row.section_title,
      content: row.content,
      tokenEstimate: Number(row.token_estimate),
    }));
  }

  const store = await readLocalStore();
  return store.chunks
    .filter((ch) => ch.documentId === documentId)
    .sort((a, b) => a.chunkIndex - b.chunkIndex)
    .map((ch) => ({
      id: ch.id,
      documentId: ch.documentId,
      chunkIndex: ch.chunkIndex,
      pageNumber: ch.pageNumber,
      sectionTitle: ch.sectionTitle,
      content: ch.content,
      tokenEstimate: ch.tokenEstimate,
    }));
}

export interface DenseSearchMatch {
  id: string;
  documentId: string;
  chunkIndex: number;
  pageNumber: number;
  sectionTitle: string;
  content: string;
  similarity: number;
}

export async function searchChunksDense(
  documentId: string,
  queryEmbedding: number[],
  limit = 12
): Promise<DenseSearchMatch[]> {
  if (getStorageBackend() === "pgvector") {
    await ensurePgSchema();
    const db = getPool();
    const vecLiteral = toPgVectorLiteral(queryEmbedding);
    const res = await db.query(
      `SELECT id, document_id, chunk_index, page_number, section_title, content,
              1 - (embedding <=> $2::vector) AS similarity
       FROM chunks
       WHERE document_id = $1
       ORDER BY embedding <=> $2::vector ASC
       LIMIT $3`,
      [documentId, vecLiteral, limit]
    );
    return res.rows.map((row) => ({
      id: row.id,
      documentId: row.document_id,
      chunkIndex: Number(row.chunk_index),
      pageNumber: Number(row.page_number),
      sectionTitle: row.section_title,
      content: row.content,
      similarity: Number(row.similarity ?? 0),
    }));
  }

  const store = await readLocalStore();
  return store.chunks
    .filter((ch) => ch.documentId === documentId)
    .map((ch) => ({
      id: ch.id,
      documentId: ch.documentId,
      chunkIndex: ch.chunkIndex,
      pageNumber: ch.pageNumber,
      sectionTitle: ch.sectionTitle,
      content: ch.content,
      similarity: cosineSimilarity(queryEmbedding, ch.embedding),
    }))
    .sort((a, b) => b.similarity - a.similarity)
    .slice(0, limit);
}

export async function deleteDocument(documentId: string): Promise<void> {
  if (getStorageBackend() === "pgvector") {
    await ensurePgSchema();
    const db = getPool();
    await db.query(`DELETE FROM documents WHERE id = $1`, [documentId]);
    return;
  }

  const store = await readLocalStore();
  store.documents = store.documents.filter((d) => d.id !== documentId);
  store.chunks = store.chunks.filter((c) => c.documentId !== documentId);
  store.concepts = store.concepts.filter((c) => c.documentId !== documentId);
  await writeLocalStore(store);
}

function buildDocumentOverview(
  document: DocumentRecord,
  concepts: ConceptNode[]
): DocumentOverview {
  const stats = {
    totalConcepts: concepts.length,
    mastered: concepts.filter((c) => c.status === "mastered").length,
    omission: concepts.filter((c) => c.status === "omission").length,
    misconception: concepts.filter((c) => c.status === "misconception").length,
    surface: concepts.filter((c) => c.status === "surface").length,
    untested: concepts.filter((c) => c.status === "untested").length,
    averageMastery:
      concepts.length > 0
        ? Math.round(concepts.reduce((sum, c) => sum + c.masteryScore, 0) / concepts.length)
        : 0,
  };

  return { document, concepts, stats };
}
