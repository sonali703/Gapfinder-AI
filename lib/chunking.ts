import type { RagConfidence, SrsIntervalDays, SrsState } from "./types";

export interface RawSection {
  pageNumber: number;
  sectionTitle: string;
  text: string;
}

export interface TextChunk {
  chunkIndex: number;
  pageNumber: number;
  sectionTitle: string;
  content: string;
  tokenEstimate: number;
}

const TARGET_CHUNK_CHARS = 1500; // ~375-425 tokens
const CHUNK_OVERLAP_CHARS = 240; // ~16% overlap to preserve causal context

/**
 * Splits structured page/heading sections into overlapping chunks while
 * preserving paragraph and sentence boundaries when possible.
 */
export function chunkSections(sections: RawSection[]): TextChunk[] {
  const chunks: TextChunk[] = [];
  let globalIndex = 0;

  for (const section of sections) {
    const cleaned = section.text.replace(/\r\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
    if (!cleaned) continue;

    if (cleaned.length <= TARGET_CHUNK_CHARS) {
      chunks.push({
        chunkIndex: globalIndex++,
        pageNumber: section.pageNumber,
        sectionTitle: section.sectionTitle,
        content: cleaned,
        tokenEstimate: Math.ceil(cleaned.length / 4),
      });
      continue;
    }

    const paragraphs = cleaned.split(/\n\n+/);
    let current = "";

    const pushChunk = (text: string) => {
      const trimmed = text.trim();
      if (!trimmed) return;
      chunks.push({
        chunkIndex: globalIndex++,
        pageNumber: section.pageNumber,
        sectionTitle: section.sectionTitle,
        content: trimmed,
        tokenEstimate: Math.ceil(trimmed.length / 4),
      });
    };

    for (const para of paragraphs) {
      if (para.length > TARGET_CHUNK_CHARS) {
        if (current.trim()) {
          pushChunk(current);
          current = "";
        }
        // Split oversized paragraph by sentence boundaries
        const sentences = para.split(/(?<=[.!?])\s+/);
        let sentenceBuffer = "";
        for (const sentence of sentences) {
          if ((sentenceBuffer + " " + sentence).length > TARGET_CHUNK_CHARS && sentenceBuffer) {
            pushChunk(sentenceBuffer);
            const overlapTail = sentenceBuffer.slice(-CHUNK_OVERLAP_CHARS);
            sentenceBuffer = overlapTail + " " + sentence;
          } else {
            sentenceBuffer = sentenceBuffer ? `${sentenceBuffer} ${sentence}` : sentence;
          }
        }
        if (sentenceBuffer.trim()) {
          current = sentenceBuffer;
        }
        continue;
      }

      const candidate = current ? `${current}\n\n${para}` : para;
      if (candidate.length > TARGET_CHUNK_CHARS && current) {
        pushChunk(current);
        const overlapTail = current.slice(-CHUNK_OVERLAP_CHARS);
        current = `${overlapTail}\n\n${para}`;
      } else {
        current = candidate;
      }
    }

    if (current.trim()) {
      pushChunk(current);
    }
  }

  return chunks;
}

/**
 * Parses raw Markdown/plain text notes into heading-aware sections.
 */
export function parseTextToSections(rawText: string): RawSection[] {
  const lines = rawText.replace(/\r\n/g, "\n").split("\n");
  const sections: RawSection[] = [];
  let currentTitle = "General Notes";
  let currentPage = 1;
  let buffer: string[] = [];

  const flush = () => {
    const joined = buffer.join("\n").trim();
    if (joined) {
      sections.push({
        pageNumber: currentPage,
        sectionTitle: currentTitle,
        text: joined,
      });
    }
    buffer = [];
  };

  for (const line of lines) {
    const pageMatch = line.match(/^---\s*Page\s+(\d+)\s*---$/i);
    if (pageMatch) {
      flush();
      currentPage = parseInt(pageMatch[1], 10) || currentPage + 1;
      continue;
    }

    const headingMatch = line.match(/^#{1,3}\s+(.+)$/);
    if (headingMatch) {
      flush();
      currentTitle = headingMatch[1].trim();
      continue;
    }

    buffer.push(line);
  }
  flush();

  if (sections.length === 0 && rawText.trim()) {
    sections.push({
      pageNumber: 1,
      sectionTitle: "Study Material",
      text: rawText.trim(),
    });
  }

  return sections;
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length === 0 || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}

const STOP_WORDS = new Set([
  "a", "an", "the", "and", "or", "but", "in", "on", "at", "to", "for", "of",
  "with", "by", "from", "as", "is", "are", "was", "were", "be", "been", "being",
  "it", "this", "that", "these", "those", "which", "who", "whom", "what", "how",
  "why", "when", "where", "can", "could", "should", "would", "do", "does", "did",
]);

export function tokenizeText(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 1 && !STOP_WORDS.has(w));
}

/**
 * Lightweight BM25 lexical scoring over candidate chunks so exact terms,
 * formulas, and acronyms contribute alongside dense vector similarity.
 */
export function computeBM25Scores(
  query: string,
  documents: { id: string; content: string; sectionTitle: string }[]
): Map<string, number> {
  const scores = new Map<string, number>();
  if (documents.length === 0) return scores;

  const queryTerms = tokenizeText(query);
  if (queryTerms.length === 0) return scores;

  const docTokens = documents.map((doc) => ({
    id: doc.id,
    tokens: tokenizeText(`${doc.sectionTitle} ${doc.content}`),
  }));

  const avgDocLen =
    docTokens.reduce((sum, d) => sum + d.tokens.length, 0) / Math.max(docTokens.length, 1);

  const docFreq = new Map<string, number>();
  for (const term of new Set(queryTerms)) {
    let df = 0;
    for (const d of docTokens) {
      if (d.tokens.includes(term)) df++;
    }
    docFreq.set(term, df);
  }

  const k1 = 1.5;
  const b = 0.75;
  const N = documents.length;

  for (const d of docTokens) {
    const tfMap = new Map<string, number>();
    for (const t of d.tokens) {
      tfMap.set(t, (tfMap.get(t) ?? 0) + 1);
    }

    let score = 0;
    for (const term of queryTerms) {
      const tf = tfMap.get(term) ?? 0;
      if (tf === 0) continue;
      const df = docFreq.get(term) ?? 0;
      const idf = Math.log((N - df + 0.5) / (df + 0.5) + 1);
      const norm = tf + k1 * (1 - b + b * (d.tokens.length / Math.max(avgDocLen, 1)));
      score += idf * ((tf * (k1 + 1)) / norm);
    }
    scores.set(d.id, score);
  }

  return scores;
}

export function computeRagConfidence(
  selected: { similarity: number; bm25Score: number }[],
  hybridUsed: boolean
): RagConfidence {
  if (selected.length === 0) {
    return {
      score: 0,
      level: "low",
      reason: "No matching source chunks were retrieved from your uploaded material.",
    };
  }

  const topSim = selected[0].similarity;
  const avgSim = selected.reduce((s, c) => s + c.similarity, 0) / selected.length;
  const maxBm25 = Math.max(...selected.map((c) => c.bm25Score));
  const lexicalBonus = hybridUsed && maxBm25 > 1.0 ? 0.12 : hybridUsed && maxBm25 > 0 ? 0.06 : 0;

  const rawScore = Math.min(1, Math.max(0, 0.65 * topSim + 0.25 * avgSim + lexicalBonus));
  const score = Math.round(rawScore * 100);

  if (score >= 62) {
    return {
      score,
      level: "high",
      reason: `Strong semantic + lexical grounding across ${selected.length} retrieved excerpts (top match ${Math.round(
        topSim * 100
      )}%).`,
    };
  }
  if (score >= 40) {
    return {
      score,
      level: "medium",
      reason: `Moderate source overlap (${Math.round(
        topSim * 100
      )}% top match); verify edge details against your notes.`,
    };
  }
  return {
    score,
    level: "low",
    reason: `Weak match (${Math.round(
      topSim * 100
    )}% top similarity)—topic may be outside or briefly mentioned in your uploaded notes.`,
  };
}

export const SRS_INTERVAL_DAYS: readonly SrsIntervalDays[] = [1, 3, 7, 14];

/**
 * Computes the next spaced-repetition interval (1d -> 3d -> 7d -> 14d)
 * and review timestamp based on whether the student remembered or forgot.
 */
export function computeNextSrsSchedule(params: {
  currentIntervalDays?: SrsIntervalDays;
  outcome: "remembered" | "forgotten";
  rememberedCount?: number;
  forgottenCount?: number;
  now?: Date;
}): {
  srsIntervalDays: SrsIntervalDays;
  nextReviewAt: string;
  srsState: SrsState;
  rememberedCount: number;
  forgottenCount: number;
} {
  const now = params.now ?? new Date();
  const prevRem = params.rememberedCount ?? 0;
  const prevForg = params.forgottenCount ?? 0;

  let nextInterval: SrsIntervalDays = 1;
  if (params.outcome === "remembered") {
    const currentIdx = params.currentIntervalDays
      ? SRS_INTERVAL_DAYS.indexOf(params.currentIntervalDays)
      : -1;
    const nextIdx = Math.min(SRS_INTERVAL_DAYS.length - 1, currentIdx + 1);
    nextInterval = SRS_INTERVAL_DAYS[Math.max(0, nextIdx)];
  } else {
    // Forgotten or weak concepts reset immediately to the 1-day interval
    nextInterval = 1;
  }

  const nextDate = new Date(now.getTime() + nextInterval * 24 * 60 * 60 * 1000);

  return {
    srsIntervalDays: nextInterval,
    nextReviewAt: nextDate.toISOString(),
    srsState: params.outcome,
    rememberedCount: params.outcome === "remembered" ? prevRem + 1 : prevRem,
    forgottenCount: params.outcome === "forgotten" ? prevForg + 1 : prevForg,
  };
}
