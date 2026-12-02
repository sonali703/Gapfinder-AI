# GapFinder AI

**GapFinder AI** is a Retrieval-Augmented Generation (RAG) study diagnostic application built with **Next.js (App Router)**, **Vercel AI SDK**, and **PostgreSQL (`pgvector`)** (with an automatic local vector-store fallback for zero-setup development).

Instead of passively summarizing PDFs or generating generic trivia, GapFinder AI places **RAG at the center of the learning diagnosis loop**: students explain concepts from memory (Feynman technique), and the system retrieves the exact ground-truth excerpts from their own lecture notes to expose **blind spots (omissions)**, **contradictions (misconceptions)**, and **surface-level buzzword recall**.

---

## 1. Problem Framing & Target User

### Who the User Is
College and exam-bound students (STEM, medicine, law, humanities) studying dense lecture notes, slides, and textbook chapters under time pressure.

### The Core Problem: The Illusion of Competence
When students re-read notes or highlight summaries, familiarity feels like understanding. In reality, three distinct failure modes only surface during exams:
1. **Omissions (Blind Spots):** Knowing the headline idea while missing a crucial mechanism, condition, or edge case.
2. **Misconceptions:** Holding an active mental model that directly contradicts the course material (e.g., *"backpropagation updates weights"* vs. *"backpropagation computes gradients; the optimizer updates weights"*).
3. **Surface Recall:** Repeating terminology without understanding causal relationships.

GapFinder AI breaks this illusion by testing free-form recall first, grading the student's mental model **strictly against retrieved excerpts from their own materials**, visualizing gaps on an interactive **SVG Knowledge Gap Map**, and coaching weak spots via a cited Socratic tutor.

---

## 2. RAG Pipeline Design & Engineering Decisions

### A. Ingestion & Metadata Preservation (`src/app/api/ingest/route.ts`)
- **PDFs (`unpdf`):** Extracted page-by-page (`mergePages: false`) so every chunk retains its exact `pageNumber`.
- **Markdown / Pasted Notes (`src/lib/chunking.ts`):** Parsed by `#` / `##` / `###` headings so every chunk carries a `sectionTitle`.
- **Why:** Students trust feedback only when they can verify it. Preserving page and section metadata enables precise source citations (`Page 4 — Vanishing Gradients`).

### B. Chunking Strategy (`src/lib/chunking.ts`)
- **Strategy:** Heading-aware recursive splitting targeting **~1,500 characters (~375–425 tokens)** with **240 characters (~16%) overlap**, breaking at paragraph and sentence boundaries.
- **Why:**
  - Chunks that are too small (~100 tokens) sever cause-and-effect chains needed to evaluate mechanistic explanations.
  - Chunks that are too large (~1,500+ tokens) dilute embedding similarity and inflate grading prompt noise.
  - Overlapping boundaries prevent definitions and formulas from splitting across chunks.

### C. Embeddings (`src/lib/ai.ts`)
- **Implementation:** Batched via Vercel AI SDK `embedMany` (batch size 64), prepending `sectionTitle` to each chunk's text before embedding.
- **Models:** Supports OpenAI (`text-embedding-3-small`) or Google Gemini (`text-embedding-004`) automatically based on environment variables.
- **Why:** Prepending the section header anchors pronoun-heavy paragraphs (e.g., *"It does this by..."*) to their topic in vector space.

### D. Hybrid Retrieval with Reciprocal Rank Fusion (`src/lib/rag.ts`)
- **Query Construction:** During gap evaluation (`/api/evaluate`), the retrieval query combines:
  `concept.title + diagnosticPrompt + studentAnswer`.
  - *Why:* Embedding the student's own answer retrieves the exact source passages relevant to any **off-script claims or misconceptions** they introduced.
- **Hybrid Ranking (Dense + BM25 RRF):**
  - **Dense cosine similarity** (via `pgvector` `<=>` operator or local cosine fallback) captures paraphrased student explanations.
  - **BM25 lexical scoring** (`computeBM25Scores`) captures exact formulas, acronyms, and domain terms (`NADH`, `dL/dW`, `Complex IV`) that dense embeddings can blur.
  - Rankings are fused via weighted **Reciprocal Rank Fusion (RRF)** (`0.68` dense + `0.32` BM25) with a similarity floor so low-relevance noise does not distort grading.

### E. Grounded Generation (`src/app/api/evaluate/route.ts` & `src/app/api/tutor/route.ts`)
1. **Concept Extraction (`generateObject` + Zod):** Extracts 3–8 testable Feynman concepts linked to chunk IDs upon ingestion.
2. **Structured Gap Diagnosis (`generateObject` + Zod):** Classifies responses into `mastered | omission | misconception | surface`, assigns a `0–100` mastery score, lists specific omissions/misconceptions, and attaches cited chunks + retrieval telemetry.
3. **Socratic Remediation Tutor (`streamText` + `useChat`):** Streams concise, cited guidance anchored to the retrieved excerpts and the student's logged gaps without giving away whole-lecture dumps.

---

## 3. Architecture Overview

```mermaid
flowchart LR
    U[Student UI: Next.js + SVG Gap Map] -->|/api/ingest| ING[Parse PDF/MD -> Chunk -> embedMany -> Concept Extraction]
    ING --> DB[(Postgres pgvector / Local Vector Store)]
    U -->|/api/evaluate| EV[Embed Query + Answer]
    EV --> RET[Hybrid RAG: pgvector Cosine + BM25 RRF]
    DB --> RET
    RET -->|Top-K Ground-Truth Chunks| LLM1[generateObject: Gap Rubric + Citations]
    LLM1 --> DB
    LLM1 --> U
    U <-->|/api/tutor useChat stream| TUT[streamText Socratic Tutor + Hybrid RAG]
    DB --> TUT
```

### Key Files
- `src/lib/ai.ts` — Provider-agnostic Vercel AI SDK wrapper (OpenAI & Google Gemini chat + `embed`/`embedMany`).
- `src/lib/chunking.ts` — Heading-aware recursive text splitter, cosine similarity, and BM25 lexical scorer.
- `src/lib/rag.ts` — Hybrid retrieval engine (Dense + BM25 via RRF) returning chunks, citations, and telemetry.
- `src/lib/store.ts` — Dual storage adapter (`pgvector` in Postgres when `DATABASE_URL` is set; persistent local JSON fallback otherwise).
- `src/app/api/ingest/route.ts` — PDF/text ingestion, chunk embedding, and initial concept graph extraction.
- `src/app/api/evaluate/route.ts` — RAG-grounded Feynman answer evaluator and mastery updater.
- `src/app/api/tutor/route.ts` — Streaming Socratic tutor grounded in retrieved excerpts and logged gaps.
- `src/components/KnowledgeGapMap.tsx` — Interactive SVG concept mastery graph with circular readiness arc.
- `src/components/GapFinderApp.tsx` — Diagnostic dashboard, readiness KPIs, Hybrid RAG telemetry bars, Markdown gap report export, and drill-weakest flow.
- `src/app/presentation/page.tsx` — Built-in 7-slide architecture & RAG presentation deck (`/presentation`).
- `src/lib/__tests__/rag-core.test.ts` — Unit tests for section parsing, overlapping chunking, BM25 scoring, and cosine similarity (`npm test`).

---

## 4. Trade-offs, Limitations & Next Steps

### Trade-offs Made
- **Untyped `vector` column in `pgvector`:** Allows switching seamlessly between 1536-dim OpenAI embeddings and 768-dim Gemini embeddings without schema migrations, at the cost of skipping a fixed-dimension HNSW index (fast exact scan is more than sufficient for per-document student study decks of 10–200 chunks, though a fixed-dim index should be used at multi-million chunk scale).
- **Document-level cap (60 chunks per upload):** Keeps ingestion latency under a few seconds on serverless functions; large textbooks should be ingested chapter-by-chapter or via background queues.
- **No user authentication yet:** Decks are currently workspace-global for frictionless assessment evaluation.

### Limitations & What I Would Build Next
1. **Cross-Encoder Reranking & Semantic Chunking:** Add a lightweight reranker step after RRF for higher precision on 100+ page textbooks.
2. **Spaced Repetition Scheduling (SM-2 / FSRS):** Schedule re-tests automatically when concepts decay or transition from `misconception` to `omission`.
3. **Multi-User Auth + Row-Level Isolation:** Add NextAuth / Clerk + user-scoped `pgvector` filtering.
4. **OCR Support for Scanned PDFs:** Route scanned slide decks through multimodal vision extraction when `unpdf` detects image-heavy pages.
5. **RAG Evaluation Harness:** Add an automated RAGAS / LLM-as-judge eval suite measuring retrieval recall@k and faithfulness of gap classifications.

---

## 5. Running Locally & Deploying to Vercel

### Local Setup
1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env.local` and set at least one AI provider key:
   ```env
   OPENAI_API_KEY=sk-...
   # or
   GOOGLE_GENERATIVE_AI_API_KEY=...
   ```
   *(Optional)* Add `DATABASE_URL` pointing to a Neon or Supabase PostgreSQL database with `pgvector` enabled. Tables and extensions are created automatically on first request. Without `DATABASE_URL`, GapFinder AI uses a local JSON vector store in `.data/gapfinder.json`.
3. Start the dev server (or run unit tests with `npm test`):
   ```bash
   npm run dev
   ```
   Open `http://localhost:3000` for the app and `http://localhost:3000/presentation` for the interactive architecture slide deck.

### Deploy to Vercel
1. Push this repository to GitHub.
2. Import the repository in **Vercel**.
3. Set Environment Variables in Vercel:
   - `OPENAI_API_KEY` (or `GOOGLE_GENERATIVE_AI_API_KEY`)
   - `DATABASE_URL` (Neon or Supabase Postgres connection string with `pgvector`)
4. Deploy.
