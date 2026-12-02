import { embedText } from "./ai";
import { computeBM25Scores, computeRagConfidence } from "./chunking";
import { getDocumentChunks, searchChunksDense } from "./store";
import type { CitationSnippet, RagConfidence } from "./types";

export { computeRagConfidence };

export interface HybridRetrievalResult {
  chunks: {
    id: string;
    pageNumber: number;
    sectionTitle: string;
    content: string;
    similarity: number;
    bm25Score: number;
    fusedScore: number;
  }[];
  citations: CitationSnippet[];
  telemetry: {
    queryUsed: string;
    topChunksCount: number;
    hybridUsed: boolean;
    topSimilarity: number;
    confidence: RagConfidence;
  };
}

/**
 * Performs Hybrid RAG retrieval combining dense vector cosine similarity
 * and BM25 lexical matching via weighted Reciprocal Rank Fusion (RRF).
 */
export async function hybridRetrieve(params: {
  documentId: string;
  query: string;
  topK?: number;
  minSimilarity?: number;
}): Promise<HybridRetrievalResult> {
  const topK = params.topK ?? 4;
  const minSimilarity = params.minSimilarity ?? 0.2;

  const [queryEmbedding, allChunks] = await Promise.all([
    embedText(params.query),
    getDocumentChunks(params.documentId),
  ]);

  if (allChunks.length === 0) {
    return {
      chunks: [],
      citations: [],
      telemetry: {
        queryUsed: params.query,
        topChunksCount: 0,
        hybridUsed: false,
        topSimilarity: 0,
        confidence: computeRagConfidence([], false),
      },
    };
  }

  const denseMatches = await searchChunksDense(
    params.documentId,
    queryEmbedding,
    Math.min(16, allChunks.length)
  );
  const bm25Scores = computeBM25Scores(
    params.query,
    allChunks.map((c) => ({ id: c.id, content: c.content, sectionTitle: c.sectionTitle }))
  );

  // Build rank maps for weighted RRF
  const denseRankMap = new Map<string, number>();
  const denseSimMap = new Map<string, number>();
  denseMatches.forEach((m, idx) => {
    denseRankMap.set(m.id, idx + 1);
    denseSimMap.set(m.id, m.similarity);
  });

  const bm25Sorted = [...allChunks]
    .map((c) => ({ id: c.id, score: bm25Scores.get(c.id) ?? 0 }))
    .sort((a, b) => b.score - a.score);
  const bm25RankMap = new Map<string, number>();
  bm25Sorted.forEach((item, idx) => {
    if (item.score > 0) {
      bm25RankMap.set(item.id, idx + 1);
    }
  });

  const rrfK = 30;
  const ranked = allChunks.map((chunk) => {
    const denseRank = denseRankMap.get(chunk.id);
    const bm25Rank = bm25RankMap.get(chunk.id);
    const similarity = denseSimMap.get(chunk.id) ?? 0;
    const bm25Score = bm25Scores.get(chunk.id) ?? 0;

    const denseRrf = denseRank ? 0.68 * (1 / (rrfK + denseRank)) : 0;
    const bm25Rrf = bm25Rank ? 0.32 * (1 / (rrfK + bm25Rank)) : 0;

    return {
      id: chunk.id,
      pageNumber: chunk.pageNumber,
      sectionTitle: chunk.sectionTitle,
      content: chunk.content,
      similarity,
      bm25Score,
      fusedScore: denseRrf + bm25Rrf,
    };
  });

  ranked.sort((a, b) => b.fusedScore - a.fusedScore);

  // Apply similarity threshold while guaranteeing at least 2 fallback chunks if doc has content
  const filtered = ranked.filter((c) => c.similarity >= minSimilarity || c.bm25Score > 0.5);
  const selected = (filtered.length >= 2 ? filtered : ranked).slice(0, topK);

  const citations: CitationSnippet[] = selected.map((c) => ({
    chunkId: c.id,
    pageNumber: c.pageNumber,
    sectionTitle: c.sectionTitle,
    excerpt: c.content.length > 260 ? `${c.content.slice(0, 257).trim()}...` : c.content,
    similarity: Number(c.similarity.toFixed(3)),
    bm25Score: Number(c.bm25Score.toFixed(2)),
    fusedScore: Number(c.fusedScore.toFixed(4)),
  }));

  const hybridUsed = bm25RankMap.size > 0;
  return {
    chunks: selected,
    citations,
    telemetry: {
      queryUsed: params.query,
      topChunksCount: selected.length,
      hybridUsed,
      topSimilarity: selected[0] ? Number(selected[0].similarity.toFixed(3)) : 0,
      confidence: computeRagConfidence(selected, hybridUsed),
    },
  };
}
