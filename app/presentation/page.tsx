"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  Brain,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Cpu,
  Database,
  Layers,
  Printer,
  Search,
  Sparkles,
  Target,
} from "lucide-react";

interface SlideItem {
  id: string;
  tag: string;
  title: string;
  subtitle: string;
  render: () => React.ReactNode;
}

const SLIDES: SlideItem[] = [
  {
    id: "problem",
    tag: "01 / Problem & Target User",
    title: "GapFinder AI",
    subtitle: "Exposing blind spots & misconceptions before exam day using RAG",
    render: () => (
      <div className="grid gap-6 md:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-6">
          <div className="mb-2 text-xs font-bold uppercase tracking-wider text-indigo-600">
            Who the User Is
          </div>
          <p className="text-sm leading-relaxed text-slate-700">
            College and exam-bound students preparing from dense lecture notes, slides, and textbooks who need to know <strong>what they actually understand</strong> versus what merely feels familiar.
          </p>
          <div className="mt-5 text-xs font-bold uppercase tracking-wider text-rose-600">
            The Core Problem: Illusion of Competence
          </div>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-700">
            Re-reading notes or using generic PDF summarizers creates passive recognition. Hidden blind spots, causal gaps, and false beliefs only surface when it is too late—on the exam.
          </p>
        </div>

        <div className="flex flex-col justify-between rounded-2xl border border-indigo-200 bg-indigo-50/70 p-6">
          <div>
            <div className="mb-3 text-xs font-bold uppercase tracking-wider text-indigo-700">
              How GapFinder AI Solves It
            </div>
            <ul className="space-y-3 text-sm text-slate-800">
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <span>
                  <strong>Feynman Recall First:</strong> Students explain concepts from memory instead of guessing multiple-choice answers.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <span>
                  <strong>RAG-Grounded Gap Detection:</strong> Hybrid retrieval fetches the exact source chunks to catch omissions and contradictions.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <span>
                  <strong>Visual Gap Map + Socratic Tutor:</strong> Color-coded SVG mastery map prioritizes weak spots for targeted remediation.
                </span>
              </li>
            </ul>
          </div>
          <div className="mt-5 rounded-xl bg-white/90 px-4 py-3 text-xs font-medium text-indigo-900">
            Tech Stack: Next.js 16 (App Router) • Vercel AI SDK • OpenAI / Gemini • Postgres pgvector + BM25
          </div>
        </div>
      </div>
    ),
  },
  {
    id: "rag-central",
    tag: "02 / Why RAG Is Central",
    title: "RAG Drives the Learning Loop — Not an Add-On",
    subtitle: "Every stage of diagnosis, grading, and tutoring depends on retrieved ground-truth excerpts",
    render: () => (
      <div className="grid gap-4 md:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="mb-3 inline-flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-100 text-indigo-700">
            <BookOpen className="h-5 w-5" />
          </div>
          <h4 className="text-sm font-bold text-slate-900">1. Grounded Concept Graph</h4>
          <p className="mt-2 text-xs leading-relaxed text-slate-600">
            Upon upload, chunks are embedded and sampled to extract 3–8 exam-worthy concepts linked directly to `ChunkIDs`, generating open-ended Feynman prompts.
          </p>
        </div>

        <div className="rounded-2xl border border-indigo-300 bg-indigo-50/50 p-5 shadow-xs">
          <div className="mb-3 inline-flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white">
            <Search className="h-5 w-5" />
          </div>
          <h4 className="text-sm font-bold text-slate-900">2. Answer-Driven Retrieval</h4>
          <p className="mt-2 text-xs leading-relaxed text-slate-700">
            On submit, the app embeds <code>concept + prompt + studentAnswer</code> together. Including the student&apos;s own claims pulls the exact passages needed to verify or refute misconceptions.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="mb-3 inline-flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
            <Target className="h-5 w-5" />
          </div>
          <h4 className="text-sm font-bold text-slate-900">3. Cited Remediation</h4>
          <p className="mt-2 text-xs leading-relaxed text-slate-600">
            Evaluations cite exact <code>Page X — Section</code> snippets. The streaming Socratic tutor uses the student&apos;s logged omissions/misconceptions + retrieved chunks to close the gap.
          </p>
        </div>
      </div>
    ),
  },
  {
    id: "architecture",
    tag: "03 / System Architecture",
    title: "End-to-End Application Architecture",
    subtitle: "Single deployable Next.js + Vercel AI SDK unit with dual pgvector / local storage",
    render: () => (
      <div className="space-y-5">
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-slate-50 p-4">
          <svg viewBox="0 0 820 220" className="h-auto w-full min-w-[620px]">
            <defs>
              <marker id="arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
                <path d="M0,0 L8,4 L0,8 Z" fill="#4f46e5" />
              </marker>
            </defs>

            {/* UI Box */}
            <rect x="16" y="45" width="165" height="120" rx="14" fill="#ffffff" stroke="#4f46e5" strokeWidth="2" />
            <text x="98" y="78" textAnchor="middle" fontSize="12" fontWeight="700" fill="#1e1b4b">Student UI</text>
            <text x="98" y="100" textAnchor="middle" fontSize="10" fill="#475569">SVG Gap Map</text>
            <text x="98" y="118" textAnchor="middle" fontSize="10" fill="#475569">Feynman Workspace</text>
            <text x="98" y="136" textAnchor="middle" fontSize="10" fill="#475569">useChat Tutor</text>

            {/* API Routes Box */}
            <rect x="235" y="25" width="175" height="160" rx="14" fill="#eef2ff" stroke="#6366f1" strokeWidth="1.8" />
            <text x="322" y="52" textAnchor="middle" fontSize="12" fontWeight="700" fill="#312e81">Next.js API Routes</text>
            <text x="322" y="78" textAnchor="middle" fontSize="10.5" fill="#3730a3">/api/ingest (unpdf)</text>
            <text x="322" y="103" textAnchor="middle" fontSize="10.5" fill="#3730a3">/api/evaluate (Zod)</text>
            <text x="322" y="128" textAnchor="middle" fontSize="10.5" fill="#3730a3">/api/tutor (stream)</text>
            <text x="322" y="153" textAnchor="middle" fontSize="10.5" fill="#3730a3">/api/documents</text>

            {/* Hybrid RAG Box */}
            <rect x="465" y="25" width="165" height="160" rx="14" fill="#ffffff" stroke="#0ea5e9" strokeWidth="1.8" />
            <text x="547" y="52" textAnchor="middle" fontSize="12" fontWeight="700" fill="#0c4a6e">Hybrid RAG Engine</text>
            <text x="547" y="80" textAnchor="middle" fontSize="10" fill="#334155">1,500-char Chunking</text>
            <text x="547" y="102" textAnchor="middle" fontSize="10" fill="#334155">embedMany (Batch)</text>
            <text x="547" y="124" textAnchor="middle" fontSize="10" fill="#334155">Cosine + BM25</text>
            <text x="547" y="146" textAnchor="middle" fontSize="10" fill="#0369a1" fontWeight="600">Weighted RRF Fusion</text>

            {/* Storage & LLM Box */}
            <rect x="678" y="25" width="126" height="72" rx="12" fill="#ecfdf5" stroke="#10b981" strokeWidth="1.8" />
            <text x="741" y="55" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="#065f46">Postgres</text>
            <text x="741" y="75" textAnchor="middle" fontSize="10" fill="#047857">pgvector / Local JSON</text>

            <rect x="678" y="113" width="126" height="72" rx="12" fill="#fffbeb" stroke="#f59e0b" strokeWidth="1.8" />
            <text x="741" y="143" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="#78350f">Vercel AI SDK</text>
            <text x="741" y="163" textAnchor="middle" fontSize="10" fill="#92400e">OpenAI / Gemini</text>

            {/* Arrows */}
            <line x1="181" y1="105" x2="233" y2="105" stroke="#4f46e5" strokeWidth="2" markerEnd="url(#arrow)" />
            <line x1="410" y1="105" x2="463" y2="105" stroke="#4f46e5" strokeWidth="2" markerEnd="url(#arrow)" />
            <line x1="630" y1="65" x2="676" y2="61" stroke="#4f46e5" strokeWidth="2" markerEnd="url(#arrow)" />
            <line x1="630" y1="145" x2="676" y2="149" stroke="#4f46e5" strokeWidth="2" markerEnd="url(#arrow)" />
          </svg>
        </div>

        <div className="grid gap-3 text-xs text-slate-600 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-white p-3.5">
            <strong className="text-slate-900">No Heavy Abstractions:</strong> Built directly on Vercel AI SDK + `pg` without LangChain or external vector SaaS lock-in.
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-3.5">
            <strong className="text-slate-900">Provider-Agnostic:</strong> Automatically uses OpenAI or Google Gemini based on `.env.local`.
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-3.5">
            <strong className="text-slate-900">Zero-Friction Local Mode:</strong> Falls back to `.data/gapfinder.json` when `DATABASE_URL` is unset.
          </div>
        </div>
      </div>
    ),
  },
  {
    id: "pipeline",
    tag: "04 / RAG Pipeline Decisions",
    title: "Ingestion, Chunking, Embeddings & Hybrid Retrieval",
    subtitle: "Why each design parameter was chosen for academic study material",
    render: () => (
      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-indigo-600">
            <Layers className="h-4 w-4" />
            Ingestion &amp; Chunking
          </div>
          <ul className="space-y-2 text-xs leading-relaxed text-slate-700">
            <li>
              <strong>Page &amp; Heading Metadata:</strong> `unpdf` extracts PDFs page-by-page (`mergePages: false`), while Markdown splits by `#` headers so citations stay exact.
            </li>
            <li>
              <strong>1,500 chars (~400 tokens) + 240-char overlap (~16%):</strong> Preserves full cause-and-effect mechanisms while avoiding prompt bloat and boundary splits.
            </li>
            <li>
              <strong>Section-Prefixed Embeddings:</strong> Prepends `sectionTitle` before `embedMany` so pronoun-heavy paragraphs stay anchored in vector space.
            </li>
          </ul>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-sky-600">
            <Database className="h-4 w-4" />
            Hybrid Retrieval (Dense + BM25 RRF)
          </div>
          <ul className="space-y-2 text-xs leading-relaxed text-slate-700">
            <li>
              <strong>Why Hybrid?</strong> Dense cosine similarity (`pgvector &lt;=&gt;`) catches paraphrased student explanations; BM25 (`k1=1.5, b=0.75`) catches exact symbols, equations, and acronyms (`NADH`, `dL/dW`).
            </li>
            <li>
              <strong>Weighted RRF (`k = 30`):</strong> `0.68 * dense + 0.32 * BM25` ranks top-4 chunks with a similarity floor (`&gt;= 0.20`) to block irrelevant noise.
            </li>
          </ul>
        </div>
      </div>
    ),
  },
  {
    id: "evaluation",
    tag: "05 / Diagnostic Evaluation",
    title: "4-Tier Knowledge Gap Rubric & Grounded Generation",
    subtitle: "Structured Zod outputs classify mental models strictly against retrieved excerpts",
    render: () => (
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
            <div className="text-xs font-bold text-emerald-800">Mastered (80–100)</div>
            <p className="mt-1.5 text-xs text-emerald-900">
              Accurately explains mechanisms, causal links, and boundary conditions in retrieved chunks.
            </p>
          </div>
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
            <div className="text-xs font-bold text-amber-800">Omission (45–79)</div>
            <p className="mt-1.5 text-xs text-amber-900">
              Core intuition is right, but skips specific steps, conditions, or exceptions from the notes.
            </p>
          </div>
          <div className="rounded-xl border border-violet-200 bg-violet-50 p-4">
            <div className="text-xs font-bold text-violet-800">Surface Recall (25–55)</div>
            <p className="mt-1.5 text-xs text-violet-900">
              Drops domain buzzwords without explaining how or why the mechanism works.
            </p>
          </div>
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-4">
            <div className="text-xs font-bold text-rose-800">Misconception (0–60)</div>
            <p className="mt-1.5 text-xs text-rose-900">
              Explicitly states a claim that contradicts the retrieved ground-truth excerpts.
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-700">
          <strong>Implementation:</strong> `/api/evaluate` calls `generateObject` with a strict Zod schema returning `status`, `masteryScore`, `strengths`, `missingPoints`, `misconceptions`, `followUpQuestion`, and `citedChunkIds`, plus retrieval telemetry (`topSimilarity`, `hybridUsed`).
        </div>
      </div>
    ),
  },
  {
    id: "tradeoffs",
    tag: "06 / Trade-Offs & Limitations",
    title: "Engineering Trade-Offs & Honest Limitations",
    subtitle: "Deliberate choices for assessment scope and what changes at production scale",
    render: () => (
      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-5">
          <div className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-800">
            <AlertTriangle className="h-4 w-4" />
            Trade-Offs Made
          </div>
          <ul className="space-y-2.5 text-xs leading-relaxed text-slate-700">
            <li>
              <strong>Untyped `vector` in `pgvector`:</strong> Lets OpenAI (1536-d) and Gemini (768-d) share one schema without migrations, skipping fixed-dim HNSW indexing (fast exact scan works well per study deck).
            </li>
            <li>
              <strong>60-Chunk Upload Cap:</strong> Keeps serverless ingestion fast; full textbooks should be split by chapter or queued asynchronously.
            </li>
            <li>
              <strong>Raw `pg` SQL over ORM:</strong> Gives direct control over `&lt;=&gt;` cosine distance queries with minimal overhead.
            </li>
          </ul>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-700">
            <Cpu className="h-4 w-4" />
            Current Limitations
          </div>
          <ul className="space-y-2.5 text-xs leading-relaxed text-slate-700">
            <li>
              <strong>Text-Based PDFs Only:</strong> `unpdf` reads selectable text; scanned image-only slides would need multimodal OCR.
            </li>
            <li>
              <strong>No Auth / Multi-Tenant Isolation:</strong> Decks are workspace-global for frictionless demoing.
            </li>
            <li>
              <strong>No Automated RAGAS Benchmark Yet:</strong> Verified via `tsc`, `eslint`, `next build`, and chunking/BM25 smoke tests rather than a labeled `Recall@K` eval suite.
            </li>
          </ul>
        </div>
      </div>
    ),
  },
  {
    id: "next-steps",
    tag: "07 / Roadmap & Next Steps",
    title: "What We Would Build Next",
    subtitle: "Evolving GapFinder AI into a full exam-readiness platform",
    render: () => (
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <h4 className="text-sm font-bold text-slate-900">1. Retrieval &amp; Eval Precision</h4>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
            Add a cross-encoder reranker after RRF for 100+ page textbooks and an automated golden-dataset eval harness measuring `Recall@K` and grading faithfulness.
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <h4 className="text-sm font-bold text-slate-900">2. Spaced Repetition (FSRS / SM-2)</h4>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
            Automatically schedule re-tests on concepts that had `misconception` or `omission` states so retention persists up to exam day.
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <h4 className="text-sm font-bold text-slate-900">3. Multimodal OCR Ingestion</h4>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
            Detect image-heavy PDF pages and extract diagrams, handwritten equations, and lecture slide figures via vision models.
          </p>
        </div>
        <div className="rounded-2xl border border-indigo-200 bg-indigo-50/70 p-5">
          <h4 className="text-sm font-bold text-indigo-950">4. Multi-User Auth + Row Isolation</h4>
          <p className="mt-1.5 text-xs leading-relaxed text-indigo-900">
            Scope `documents`, `chunks`, and mastery history per authenticated student in Postgres `pgvector`.
          </p>
        </div>
      </div>
    ),
  },
];

export default function PresentationPage() {
  const [current, setCurrent] = useState(0);
  const slide = SLIDES[current];

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "ArrowRight") {
        setCurrent((c) => Math.min(SLIDES.length - 1, c + 1));
      } else if (e.key === "ArrowLeft") {
        setCurrent((c) => Math.max(0, c - 1));
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <div className="min-h-screen bg-[#060918] text-slate-100 print:bg-white print:text-slate-900">
      {/* Top Bar */}
      <header className="border-b border-indigo-500/20 bg-[#090f20]/90 backdrop-blur print:hidden">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-md shadow-indigo-600/25">
              <Brain className="h-4 w-4" />
            </div>
            <div>
              <span className="text-sm font-bold text-white">GapFinder AI</span>
              <span className="ml-2 rounded-full border border-indigo-500/30 bg-indigo-500/15 px-2 py-0.5 text-[10px] font-semibold text-indigo-300">
                Architecture &amp; RAG Presentation
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-slate-800"
            >
              <Printer className="h-3.5 w-3.5 text-indigo-400" />
              Print / PDF
            </button>
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-md shadow-indigo-600/25 transition hover:from-indigo-500 hover:to-violet-500"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Open Live App
            </Link>
          </div>
        </div>
      </header>

      {/* Main Slide Canvas */}
      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        <div className="rounded-3xl border border-indigo-500/25 bg-[#0b1224]/95 p-6 shadow-2xl shadow-indigo-950/30 backdrop-blur sm:p-10 print:border-slate-200 print:bg-white">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-4">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-500/30 bg-indigo-500/15 px-3 py-1 text-xs font-bold text-indigo-300">
              <Sparkles className="h-3.5 w-3.5" />
              {slide.tag}
            </span>
            <span className="text-xs font-medium text-slate-400">
              Slide {current + 1} of {SLIDES.length} • Use ← / → keys
            </span>
          </div>

          <div className="mb-6">
            <h1 className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl print:text-slate-900">
              {slide.title}
            </h1>
            <p className="mt-1.5 text-sm text-slate-400 print:text-slate-600">{slide.subtitle}</p>
          </div>

          <div className="min-h-[290px] rounded-2xl bg-white p-5 text-slate-900 shadow-inner">{slide.render()}</div>

          {/* Slide Navigation */}
          <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-slate-800 pt-5 print:hidden">
            <button
              type="button"
              disabled={current === 0}
              onClick={() => setCurrent((c) => Math.max(0, c - 1))}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-200 transition hover:bg-slate-800 disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" />
              Previous
            </button>

            <div className="flex items-center gap-1.5">
              {SLIDES.map((s, idx) => (
                <button
                  key={s.id}
                  type="button"
                  aria-label={`Go to slide ${idx + 1}`}
                  onClick={() => setCurrent(idx)}
                  className={`h-2.5 rounded-full transition-all ${
                    idx === current ? "w-7 bg-indigo-500" : "w-2.5 bg-slate-700 hover:bg-slate-500"
                  }`}
                />
              ))}
            </div>

            <button
              type="button"
              disabled={current === SLIDES.length - 1}
              onClick={() => setCurrent((c) => Math.min(SLIDES.length - 1, c + 1))}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-2 text-xs font-semibold text-white shadow-md shadow-indigo-600/20 transition hover:from-indigo-500 hover:to-violet-500 disabled:opacity-40"
            >
              Next
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
