"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BarChart3,
  BellRing,
  BookMarked,
  BookOpen,
  Brain,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Database,
  Download,
  FileDown,
  FileText,
  HelpCircle,
  LayoutDashboard,
  Layers,
  Loader2,
  Menu,
  MessageSquareText,
  Network,
  Plus,
  Presentation,
  Sparkles,
  Target,
  Timer,
  Trash2,
  Wand2,
  X,
  XCircle,
} from "lucide-react";
import { downloadLearningReportPdf } from "@/lib/pdf-report";
import type { ConceptNode, DocumentOverview, EvaluationResult, GapStatus } from "@/lib/types";
import { ExamAnalyticsPanel } from "./ExamAnalyticsPanel";
import { FlashcardsStudio } from "./FlashcardsStudio";
import { IngestPanel } from "./IngestPanel";
import { KnowledgeGapMap } from "./KnowledgeGapMap";
import { LearningProgressCharts } from "./LearningProgressCharts";
import { PdfChatPanel } from "./PdfChatPanel";
import { PlannerRemindersPanel } from "./PlannerRemindersPanel";
import { QuizExamStudio } from "./QuizExamStudio";
import { SourceMaterialViewer } from "./SourceMaterialViewer";
import { TutorPanel } from "./TutorPanel";

interface HealthPayload {
  ai: {
    configured: boolean;
    provider: string;
    chatModel: string;
    embeddingModel: string;
  };
  storage: "pgvector" | "local";
}

type WorkspaceSection =
  | "all"
  | "analytics"
  | "map"
  | "diagnostic"
  | "quiz"
  | "exam"
  | "flashcards"
  | "planner"
  | "pdf-chat"
  | "source"
  | "tutor";

const GAP_BADGE: Record<GapStatus, { label: string; classes: string; dot: string }> = {
  mastered: {
    label: "Mastered",
    classes: "border-emerald-500/35 bg-emerald-500/10 text-emerald-300",
    dot: "bg-emerald-400",
  },
  omission: {
    label: "Blind Spot",
    classes: "border-amber-500/35 bg-amber-500/10 text-amber-300",
    dot: "bg-amber-400",
  },
  misconception: {
    label: "Misconception",
    classes: "border-rose-500/35 bg-rose-500/10 text-rose-300",
    dot: "bg-rose-400",
  },
  surface: {
    label: "Surface Recall",
    classes: "border-violet-500/35 bg-violet-500/10 text-violet-300",
    dot: "bg-violet-400",
  },
  untested: {
    label: "Untested",
    classes: "border-slate-700 bg-slate-800/80 text-slate-300",
    dot: "bg-slate-400",
  },
};

export function GapFinderApp() {
  const [health, setHealth] = useState<HealthPayload | null>(null);
  const [documents, setDocuments] = useState<DocumentOverview[]>([]);
  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);
  const [selectedConceptId, setSelectedConceptId] = useState<string | null>(null);
  const [activeSection, setActiveSection] = useState<WorkspaceSection>("all");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [showIngest, setShowIngest] = useState(false);
  const [loadingDocs, setLoadingDocs] = useState(true);

  const [studentAnswer, setStudentAnswer] = useState("");
  const [evaluating, setEvaluating] = useState(false);
  const [evalError, setEvalError] = useState<string | null>(null);
  const [latestEval, setLatestEval] = useState<EvaluationResult | null>(null);
  const [showCitations, setShowCitations] = useState(true);

  const loadHealthAndDocs = useCallback(async (preferredDocId?: string) => {
    try {
      const [hRes, dRes] = await Promise.all([fetch("/api/health"), fetch("/api/documents")]);
      if (hRes.ok) {
        setHealth(await hRes.json());
      }
      if (dRes.ok) {
        const data = (await dRes.json()) as { documents: DocumentOverview[] };
        setDocuments(data.documents);
        const targetDoc =
          data.documents.find((d) => d.document.id === preferredDocId) ?? data.documents[0];
        if (targetDoc) {
          setSelectedDocId(targetDoc.document.id);
          setSelectedConceptId((prev) => {
            const existsInDoc = targetDoc.concepts.some((c) => c.id === prev);
            return existsInDoc ? prev : targetDoc.concepts[0]?.id ?? null;
          });
          setShowIngest(false);
        } else {
          setSelectedDocId(null);
          setSelectedConceptId(null);
          setShowIngest(true);
        }
      }
    } finally {
      setLoadingDocs(false);
    }
  }, []);

  useEffect(() => {
    void loadHealthAndDocs();
  }, [loadHealthAndDocs]);

  const activeDoc = useMemo(
    () => documents.find((d) => d.document.id === selectedDocId) ?? null,
    [documents, selectedDocId]
  );

  const activeConcept: ConceptNode | null = useMemo(() => {
    if (!activeDoc) return null;
    return activeDoc.concepts.find((c) => c.id === selectedConceptId) ?? activeDoc.concepts[0] ?? null;
  }, [activeDoc, selectedConceptId]);

  const totalAttempts = useMemo(() => {
    if (!activeDoc) return 0;
    return activeDoc.concepts.reduce((sum, c) => sum + c.attemptsCount, 0);
  }, [activeDoc]);

  const measuredGapPercent = useMemo(() => {
    if (!activeDoc) return 0;
    const tested = activeDoc.concepts.filter((c) => c.attemptsCount > 0);
    if (tested.length === 0) return 0;
    const testedAvg =
      tested.reduce((sum, c) => sum + c.masteryScore, 0) / tested.length;
    return Math.max(0, Math.round(100 - testedAvg));
  }, [activeDoc]);

  function selectConcept(conceptId: string) {
    setSelectedConceptId(conceptId);
    setStudentAnswer("");
    setEvalError(null);
    setLatestEval(null);
  }

  function drillWeakestConcept() {
    if (!activeDoc || activeDoc.concepts.length === 0) return;
    const priorityOrder: Record<GapStatus, number> = {
      misconception: 0,
      omission: 1,
      surface: 2,
      untested: 3,
      mastered: 4,
    };
    const sorted = [...activeDoc.concepts].sort((a, b) => {
      const diff = priorityOrder[a.status] - priorityOrder[b.status];
      return diff !== 0 ? diff : a.masteryScore - b.masteryScore;
    });
    selectConcept(sorted[0].id);
    if (activeSection === "analytics" || activeSection === "map") {
      setActiveSection("diagnostic");
    }
  }

  function exportGapReport() {
    if (!activeDoc) return;
    const lines: string[] = [
      `# GapFinder AI — Study Gap Report`,
      `**Deck:** ${activeDoc.document.title}`,
      `**Overall Readiness:** ${activeDoc.stats.averageMastery}%`,
      `**Mastered:** ${activeDoc.stats.mastered}/${activeDoc.stats.totalConcepts} | **Omissions:** ${activeDoc.stats.omission} | **Misconceptions:** ${activeDoc.stats.misconception} | **Surface:** ${activeDoc.stats.surface} | **Untested:** ${activeDoc.stats.untested}`,
      "",
      "---",
      "",
    ];

    for (const c of activeDoc.concepts) {
      lines.push(`## ${c.title} (${c.status.toUpperCase()} — ${c.masteryScore}%)`);
      lines.push(`- **Prompt:** ${c.diagnosticPrompt}`);
      if (c.lastFeedback) lines.push(`- **Diagnosis:** ${c.lastFeedback}`);
      if (c.lastMisconceptions && c.lastMisconceptions.length > 0) {
        lines.push(`- **Misconceptions to Correct:**`);
        c.lastMisconceptions.forEach((m) => lines.push(`  - ${m}`));
      }
      if (c.lastMissingPoints && c.lastMissingPoints.length > 0) {
        lines.push(`- **Missing Points to Review:**`);
        c.lastMissingPoints.forEach((m) => lines.push(`  - ${m}`));
      }
      if (c.lastCitations && c.lastCitations.length > 0) {
        const refs = c.lastCitations
          .map((cit) => `Page ${cit.pageNumber} (${cit.sectionTitle})`)
          .join(", ");
        lines.push(`- **Source References:** ${refs}`);
      }
      lines.push("");
    }

    const blob = new Blob([lines.join("\n")], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${activeDoc.document.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-gap-report.md`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function fillDemoAttempt() {
    if (!activeConcept) return;
    setStudentAnswer(
      `For ${activeConcept.title}, the main process works by transforming inputs step-by-step and updating the system directly during the main pass, though I am not sure about the exact edge cases or mathematical conditions.`
    );
  }

  async function handleDeleteDoc(docId: string) {
    const res = await fetch(`/api/documents?id=${encodeURIComponent(docId)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      await loadHealthAndDocs();
    }
  }

  async function handleEvaluate(e: React.FormEvent) {
    e.preventDefault();
    if (!activeConcept || studentAnswer.trim().length < 5) return;
    setEvaluating(true);
    setEvalError(null);

    try {
      const res = await fetch("/api/evaluate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          conceptId: activeConcept.id,
          studentAnswer: studentAnswer.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Evaluation failed.");

      setLatestEval(data.evaluation as EvaluationResult);
      setDocuments((prev) =>
        prev.map((overview) => {
          if (overview.document.id !== activeConcept.documentId) return overview;
          const updatedConcepts = overview.concepts.map((c) =>
            c.id === activeConcept.id ? (data.concept as ConceptNode) : c
          );
          const avg =
            updatedConcepts.length > 0
              ? Math.round(
                  updatedConcepts.reduce((s, c) => s + c.masteryScore, 0) / updatedConcepts.length
                )
              : 0;
          return {
            ...overview,
            concepts: updatedConcepts,
            stats: {
              totalConcepts: updatedConcepts.length,
              mastered: updatedConcepts.filter((c) => c.status === "mastered").length,
              omission: updatedConcepts.filter((c) => c.status === "omission").length,
              misconception: updatedConcepts.filter((c) => c.status === "misconception").length,
              surface: updatedConcepts.filter((c) => c.status === "surface").length,
              untested: updatedConcepts.filter((c) => c.status === "untested").length,
              averageMastery: avg,
            },
          };
        })
      );
    } catch (err) {
      setEvalError(err instanceof Error ? err.message : "Failed to evaluate response.");
    } finally {
      setEvaluating(false);
    }
  }

  const displayedFeedback = latestEval
    ? {
        status: latestEval.status,
        score: latestEval.masteryScore,
        summary: latestEval.summaryFeedback,
        strengths: latestEval.strengths,
        missingPoints: latestEval.missingPoints,
        misconceptions: latestEval.misconceptions,
        followUp: latestEval.followUpQuestion,
        citations: latestEval.citations,
        telemetry: latestEval.retrievalTelemetry,
      }
    : activeConcept && activeConcept.attemptsCount > 0
      ? {
          status: activeConcept.status,
          score: activeConcept.masteryScore,
          summary: activeConcept.lastFeedback ?? "",
          strengths: [],
          missingPoints: activeConcept.lastMissingPoints ?? [],
          misconceptions: activeConcept.lastMisconceptions ?? [],
          followUp: undefined,
          citations: activeConcept.lastCitations ?? [],
          telemetry: null,
        }
      : null;

  const navItems: { id: WorkspaceSection; label: string; icon: React.ReactNode }[] = [
    { id: "all", label: "Overview & Workspace", icon: <LayoutDashboard className="h-4 w-4" /> },
    { id: "analytics", label: "Heatmap, Syllabus & Strategy", icon: <BarChart3 className="h-4 w-4" /> },
    { id: "map", label: "Dependency & Gap Map", icon: <Network className="h-4 w-4" /> },
    { id: "diagnostic", label: "Feynman Diagnostic", icon: <Target className="h-4 w-4" /> },
    { id: "quiz", label: "AI Quiz Generator", icon: <HelpCircle className="h-4 w-4" /> },
    { id: "exam", label: "Adaptive Mock Exam", icon: <Timer className="h-4 w-4" /> },
    { id: "flashcards", label: "AI Flashcards", icon: <Layers className="h-4 w-4" /> },
    { id: "planner", label: "Spaced Repetition & Plan", icon: <CalendarDays className="h-4 w-4" /> },
    { id: "pdf-chat", label: "Chat With PDF", icon: <BookMarked className="h-4 w-4" /> },
    { id: "source", label: "Uploaded File Viewer", icon: <FileText className="h-4 w-4" /> },
    { id: "tutor", label: "Socratic AI Tutor", icon: <MessageSquareText className="h-4 w-4" /> },
  ];

  const showAnalytics = activeSection === "all" || activeSection === "analytics";
  const showMap = activeSection === "all" || activeSection === "map";
  const showDiagnostic = activeSection === "all" || activeSection === "diagnostic";
  const showTutor = activeSection === "all" || activeSection === "tutor";
  const showQuizOrExam = activeSection === "quiz" || activeSection === "exam";
  const showFlashcards = activeSection === "flashcards";
  const showPlanner = activeSection === "planner";
  const showPdfChat = activeSection === "pdf-chat";
  const showSourceViewer = activeSection === "source";

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between p-4">
      <div className="space-y-6">
        {/* Brand */}
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 via-violet-500 to-blue-600 text-white shadow-lg shadow-indigo-600/30">
              <Brain className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="text-sm font-bold tracking-tight text-white">
                  GapFinder AI
                </span>
                <span className="rounded bg-indigo-500/20 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-indigo-300 ring-1 ring-indigo-500/30">
                  RAG
                </span>
              </div>
              <p className="text-[11px] text-slate-400">Exam Diagnostics</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white lg:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Navigation */}
        <div>
          <div className="mb-2 px-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">
            Workspace
          </div>
          <nav className="space-y-1">
            {navItems.map((item) => {
              const isActive = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveSection(item.id);
                    setMobileNavOpen(false);
                  }}
                  className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium transition ${
                    isActive
                      ? "bg-gradient-to-r from-indigo-600/25 to-violet-600/15 text-white ring-1 ring-indigo-500/40"
                      : "text-slate-400 hover:bg-slate-800/60 hover:text-slate-200"
                  }`}
                >
                  <span className={isActive ? "text-indigo-400" : "text-slate-500"}>
                    {item.icon}
                  </span>
                  {item.label}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => {
                setShowIngest((v) => !v);
                setMobileNavOpen(false);
              }}
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-slate-400 transition hover:bg-slate-800/60 hover:text-slate-200"
            >
              <Plus className="h-4 w-4 text-indigo-400" />
              {showIngest ? "Close Upload Studio" : "Upload PDF / Notes"}
            </button>
            <Link
              href="/presentation"
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-slate-400 transition hover:bg-slate-800/60 hover:text-slate-200"
            >
              <Presentation className="h-4 w-4 text-violet-400" />
              Architecture &amp; Slides
            </Link>
          </nav>
        </div>

        {/* Study Decks Library */}
        <div>
          <div className="mb-2 flex items-center justify-between px-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
              Study Decks ({documents.length})
            </span>
          </div>
          <div className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
            {documents.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-800 px-3 py-4 text-center text-[11px] text-slate-500">
                No decks indexed yet
              </div>
            ) : (
              documents.map((doc) => {
                const isActive = doc.document.id === activeDoc?.document.id;
                return (
                  <div
                    key={doc.document.id}
                    className={`group flex items-start justify-between gap-2 rounded-xl border p-2.5 transition ${
                      isActive
                        ? "border-indigo-500/45 bg-indigo-500/10"
                        : "border-slate-800/80 bg-slate-900/40 hover:border-slate-700 hover:bg-slate-900/80"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedDocId(doc.document.id);
                        selectConcept(doc.concepts[0]?.id ?? "");
                        setMobileNavOpen(false);
                      }}
                      className="flex-1 text-left"
                    >
                      <div className="line-clamp-1 text-xs font-semibold text-slate-100">
                        {doc.document.title}
                      </div>
                      <div className="mt-1 flex items-center gap-2 text-[10px] text-slate-400">
                        <span>{doc.document.chunkCount} chunks</span>
                        <span>•</span>
                        <span className="font-semibold text-indigo-300">
                          {doc.stats.averageMastery}% ready
                        </span>
                      </div>
                    </button>
                    <button
                      type="button"
                      title="Delete deck"
                      onClick={() => void handleDeleteDoc(doc.document.id)}
                      className="rounded-md p-1 text-slate-500 opacity-75 transition hover:bg-rose-500/15 hover:text-rose-300 group-hover:opacity-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Bottom Engine Status Card */}
      {health && (
        <div className="mt-4 rounded-xl border border-indigo-500/20 bg-[#070b18] p-3 text-[11px]">
          <div className="mb-1.5 flex items-center justify-between">
            <span className="font-semibold text-slate-300">RAG Engine Status</span>
            <span
              className={`h-2 w-2 rounded-full ${
                health.ai.configured ? "bg-emerald-400" : "bg-amber-400"
              }`}
            />
          </div>
          <div className="space-y-1 text-slate-400">
            <div className="flex items-center gap-1.5">
              <Sparkles className="h-3 w-3 text-indigo-400" />
              <span className="truncate">
                {health.ai.configured
                  ? `${health.ai.provider.toUpperCase()} • ${health.ai.chatModel}`
                  : "API Key Required"}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <Database className="h-3 w-3 text-violet-400" />
              <span>
                {health.storage === "pgvector" ? "Postgres + pgvector" : "Local Vector Store"}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#060918] text-slate-100">
      {/* Desktop Persistent Sidebar */}
      <aside className="hidden w-72 shrink-0 border-r border-indigo-500/15 bg-[#090f20]/95 lg:sticky lg:top-0 lg:block lg:h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-xs"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative z-10 h-full w-72 border-r border-indigo-500/20 bg-[#090f20]">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Command Header */}
        <header className="sticky top-0 z-20 border-b border-indigo-500/15 bg-[#060918]/85 backdrop-blur-md">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                className="rounded-lg border border-slate-800 bg-slate-900 p-2 text-slate-300 hover:bg-slate-800 lg:hidden"
                aria-label="Open navigation"
              >
                <Menu className="h-4 w-4" />
              </button>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-sm font-bold text-white sm:text-base">
                    {activeDoc ? activeDoc.document.title : "AI Study Gap Studio"}
                  </h1>
                  {activeDoc && (
                    <span className="hidden rounded-full border border-indigo-500/30 bg-indigo-500/10 px-2 py-0.5 text-[10px] font-semibold text-indigo-300 sm:inline-flex">
                      {activeDoc.document.chunkCount} Vector Chunks
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-400">
                  Expose blind spots, misconceptions &amp; surface recall grounded in your study materials
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {activeDoc && (
                <>
                  <button
                    type="button"
                    onClick={() => setActiveSection("source")}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-500/30 bg-indigo-500/10 px-3 py-1.5 text-xs font-semibold text-indigo-200 transition hover:bg-indigo-500/20"
                  >
                    <FileText className="h-3.5 w-3.5 text-indigo-300" />
                    View Uploaded File
                  </button>
                  <button
                    type="button"
                    onClick={drillWeakestConcept}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-300 transition hover:bg-amber-500/20"
                  >
                    <Target className="h-3.5 w-3.5" />
                    Drill Weakest
                  </button>
                  <button
                    type="button"
                    onClick={() => void downloadLearningReportPdf(activeDoc)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-500/35 bg-indigo-500/15 px-3 py-1.5 text-xs font-semibold text-indigo-200 transition hover:bg-indigo-500/25"
                  >
                    <FileDown className="h-3.5 w-3.5 text-indigo-300" />
                    PDF Report
                  </button>
                  <button
                    type="button"
                    onClick={exportGapReport}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700/80 bg-slate-900/80 px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:border-indigo-500/40 hover:bg-slate-800"
                  >
                    <Download className="h-3.5 w-3.5 text-indigo-400" />
                    Export (.md)
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => setShowIngest((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-md shadow-indigo-600/25 transition hover:from-indigo-500 hover:to-violet-500"
              >
                <Plus className="h-3.5 w-3.5" />
                {showIngest ? "Hide Upload" : "Add Study Material"}
              </button>
            </div>
          </div>
        </header>

        {/* Main Scroll Workspace */}
        <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-4 py-6 sm:px-6">
          {health && !health.ai.configured && (
            <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4 text-xs text-amber-200">
              <p className="font-semibold text-amber-100">
                Setup Required: Add an AI Provider API Key
              </p>
              <p className="mt-1 text-amber-200/90">
                Create a <code className="rounded bg-amber-950/60 px-1.5 py-0.5">.env.local</code> file in the project root with{" "}
                <code className="rounded bg-amber-950/60 px-1.5 py-0.5">OPENAI_API_KEY=...</code> or{" "}
                <code className="rounded bg-amber-950/60 px-1.5 py-0.5">GOOGLE_GENERATIVE_AI_API_KEY=...</code> and restart the dev server.
              </p>
            </div>
          )}

          {showIngest && (
            <IngestPanel
              aiConfigured={health?.ai.configured ?? true}
              onIngested={(newDocId) => {
                void loadHealthAndDocs(newDocId);
              }}
            />
          )}

          {loadingDocs ? (
            <div className="flex items-center justify-center py-24 text-sm text-slate-400">
              <Loader2 className="mr-2.5 h-5 w-5 animate-spin text-indigo-400" />
              Loading your RAG knowledge workspace...
            </div>
          ) : !activeDoc ? (
            <div className="rounded-2xl border border-indigo-500/20 bg-[#0b1224]/90 p-10 text-center shadow-xl">
              <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500/20 to-violet-500/20 text-indigo-400 ring-1 ring-indigo-500/30">
                <BookOpen className="h-7 w-7" />
              </div>
              <h2 className="text-lg font-bold text-white">
                Ready to Find Your Knowledge Gaps
              </h2>
              <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-slate-400">
                Upload a lecture PDF, paste your notes, or launch one of the 1-click sample courses above to build your interactive Knowledge Gap Map.
              </p>
            </div>
          ) : (
            <div className="space-y-6">
              {/* Smart Revision Reminder Strip */}
              {activeDoc.stats.misconception + activeDoc.stats.omission + activeDoc.stats.surface > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/30 bg-gradient-to-r from-amber-500/10 via-rose-500/10 to-indigo-500/10 px-4 py-3 text-xs">
                  <div className="flex items-center gap-2.5 text-amber-100">
                    <BellRing className="h-4 w-4 shrink-0 text-amber-400" />
                    <span>
                      <strong>Smart Revision Reminder:</strong> You have{" "}
                      {activeDoc.stats.misconception + activeDoc.stats.omission + activeDoc.stats.surface}{" "}
                      weak topic(s) needing review before your exam.
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setActiveSection("planner")}
                      className="rounded-lg border border-amber-400/35 bg-amber-500/15 px-2.5 py-1 text-[11px] font-semibold text-amber-200 transition hover:bg-amber-500/25"
                    >
                      Open Study Planner
                    </button>
                    <button
                      type="button"
                      onClick={drillWeakestConcept}
                      className="rounded-lg bg-amber-500 px-2.5 py-1 text-[11px] font-semibold text-slate-950 transition hover:bg-amber-400"
                    >
                      Revise Weakest
                    </button>
                  </div>
                </div>
              )}

              {/* Quick AI Study Suite Bar */}
              <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-indigo-500/20 bg-[#0b1224]/80 p-2.5">
                {[
                  { id: "all" as const, label: "Overview", icon: <LayoutDashboard className="h-3.5 w-3.5" /> },
                  { id: "analytics" as const, label: "Heatmap & Syllabus", icon: <BarChart3 className="h-3.5 w-3.5" /> },
                  { id: "quiz" as const, label: "AI Quiz", icon: <HelpCircle className="h-3.5 w-3.5" /> },
                  { id: "exam" as const, label: "Mock Exam", icon: <Timer className="h-3.5 w-3.5" /> },
                  { id: "flashcards" as const, label: "Flashcards", icon: <Layers className="h-3.5 w-3.5" /> },
                  { id: "planner" as const, label: "Planner & Reminders", icon: <CalendarDays className="h-3.5 w-3.5" /> },
                  { id: "pdf-chat" as const, label: "Chat With PDF", icon: <BookMarked className="h-3.5 w-3.5" /> },
                  { id: "source" as const, label: "Uploaded File", icon: <FileText className="h-3.5 w-3.5" /> },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveSection(tab.id)}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                      activeSection === tab.id
                        ? "bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-sm"
                        : "text-slate-300 hover:bg-slate-800/80 hover:text-white"
                    }`}
                  >
                    {tab.icon}
                    {tab.label}
                  </button>
                ))}
              </div>

              {/* Analytics KPI Strip */}
              {showAnalytics && (
                <>
                  <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                    <div className="rounded-2xl border border-indigo-500/20 bg-[#0b1224]/90 p-4 shadow-lg shadow-indigo-950/20 transition hover:border-indigo-400/40">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-slate-400">Exam Readiness</span>
                        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-500/15 text-indigo-400">
                          <Sparkles className="h-3.5 w-3.5" />
                        </span>
                      </div>
                      <div className="mt-2 flex items-baseline gap-2">
                        <span className="text-2xl font-extrabold text-white tabular-nums">
                          {activeDoc.stats.averageMastery}%
                        </span>
                        <span className="text-[11px] text-indigo-300">overall</span>
                      </div>
                      <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-violet-500 transition-all duration-500"
                          style={{ width: `${Math.max(4, activeDoc.stats.averageMastery)}%` }}
                        />
                      </div>
                    </div>

                    <div className="rounded-2xl border border-emerald-500/20 bg-[#0b1224]/90 p-4 shadow-lg shadow-indigo-950/20 transition hover:border-emerald-400/40">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-slate-400">Mastered</span>
                        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        </span>
                      </div>
                      <div className="mt-2 flex items-baseline gap-1.5">
                        <span className="text-2xl font-extrabold text-emerald-300 tabular-nums">
                          {activeDoc.stats.mastered}
                        </span>
                        <span className="text-xs text-slate-400">
                          / {activeDoc.stats.totalConcepts} concepts
                        </span>
                      </div>
                      <p className="mt-2 text-[11px] text-slate-500">Verified against source</p>
                    </div>

                    <div className="rounded-2xl border border-rose-500/20 bg-[#0b1224]/90 p-4 shadow-lg shadow-indigo-950/20 transition hover:border-rose-400/40">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-slate-400">Knowledge Gap %</span>
                        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-rose-500/15 text-rose-400">
                          <AlertTriangle className="h-3.5 w-3.5" />
                        </span>
                      </div>
                      <div className="mt-2 flex items-baseline gap-2">
                        <span className="text-2xl font-extrabold text-rose-300 tabular-nums">
                          {measuredGapPercent}%
                        </span>
                        <span className="text-[11px] text-slate-400">
                          ({activeDoc.stats.misconception +
                            activeDoc.stats.omission +
                            activeDoc.stats.surface}{" "}
                          weak)
                        </span>
                      </div>
                      <p className="mt-2 text-[11px] text-slate-500">
                        {activeDoc.stats.misconception} misconc. • {activeDoc.stats.omission} omiss.
                      </p>
                    </div>

                    <div className="rounded-2xl border border-violet-500/20 bg-[#0b1224]/90 p-4 shadow-lg shadow-indigo-950/20 transition hover:border-violet-400/40">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-slate-400">Study Activity</span>
                        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-violet-500/15 text-violet-400">
                          <Activity className="h-3.5 w-3.5" />
                        </span>
                      </div>
                      <div className="mt-2 flex items-baseline gap-2">
                        <span className="text-2xl font-extrabold text-white tabular-nums">
                          {totalAttempts}
                        </span>
                        <span className="text-[11px] text-slate-400">evaluations</span>
                      </div>
                      <p className="mt-2 text-[11px] text-slate-500">
                        {activeDoc.stats.untested} concepts untested
                      </p>
                    </div>
                  </div>

                  {/* Learning Progress Charts */}
                  <LearningProgressCharts
                    overview={activeDoc}
                    selectedConceptId={activeConcept?.id ?? null}
                    onSelectConcept={selectConcept}
                  />

                  {/* Knowledge Gap Heatmap, AI Syllabus Coverage & Personalized Exam Strategy */}
                  <ExamAnalyticsPanel
                    key={activeDoc.document.id}
                    documentId={activeDoc.document.id}
                    documentTitle={activeDoc.document.title}
                    concepts={activeDoc.concepts}
                    onSelectConcept={(conceptId) => {
                      selectConcept(conceptId);
                      setActiveSection("diagnostic");
                    }}
                  />
                </>
              )}

              {/* Interactive SVG Knowledge Map */}
              {showMap && (
                <KnowledgeGapMap
                  documentTitle={activeDoc.document.title}
                  concepts={activeDoc.concepts}
                  selectedConceptId={activeConcept?.id ?? null}
                  onSelectConcept={selectConcept}
                />
              )}

              {/* Concept Selector Strip + Feynman Diagnostic Studio */}
              {(showDiagnostic || showTutor) && (
                <div className="rounded-2xl border border-indigo-500/20 bg-[#0b1224]/90 p-4 shadow-lg shadow-indigo-950/20 backdrop-blur">
                  <div className="mb-3 flex items-center justify-between">
                    <div className="flex items-center gap-2 text-xs font-semibold text-slate-300">
                      <Layers className="h-3.5 w-3.5 text-indigo-400" />
                      Select Concept to Diagnose or Tutor
                    </div>
                    <span className="rounded-full border border-indigo-500/25 bg-indigo-500/10 px-2.5 py-0.5 text-[10px] font-semibold text-indigo-300">
                      {activeDoc.concepts.length} auto-extracted concepts
                    </span>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {activeDoc.concepts.map((concept) => {
                      const isSelected = concept.id === activeConcept?.id;
                      const badge = GAP_BADGE[concept.status];
                      return (
                        <button
                          key={concept.id}
                          type="button"
                          onClick={() => selectConcept(concept.id)}
                          className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left transition ${
                            isSelected
                              ? "border-indigo-400/70 bg-indigo-500/15 shadow-sm shadow-indigo-500/10"
                              : "border-slate-800 bg-[#070b18]/80 hover:border-indigo-500/35 hover:bg-slate-900"
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            <span className={`h-2 w-2 shrink-0 rounded-full ${badge.dot}`} />
                            <span className="truncate text-xs font-semibold text-slate-100">
                              {concept.title}
                            </span>
                          </div>
                          <span
                            className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${badge.classes}`}
                          >
                            {concept.attemptsCount > 0 ? `${concept.masteryScore}%` : badge.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Feynman Diagnostic Workspace */}
              {showDiagnostic && activeConcept && (
                <div className="animate-fade-up rounded-2xl border border-indigo-500/25 bg-[#0b1224]/95 p-6 shadow-xl shadow-indigo-950/30 backdrop-blur">
                  <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-md border border-slate-700 bg-slate-800/80 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-300">
                          {activeConcept.difficulty}
                        </span>
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                            GAP_BADGE[activeConcept.status].classes
                          }`}
                        >
                          {GAP_BADGE[activeConcept.status].label}
                          {activeConcept.attemptsCount > 0
                            ? ` • ${activeConcept.masteryScore}%`
                            : ""}
                        </span>
                      </div>
                      <h2 className="mt-2 text-lg font-bold text-white">
                        {activeConcept.title}
                      </h2>
                      <p className="mt-1 text-xs text-slate-400">{activeConcept.summary}</p>
                    </div>
                  </div>

                  {/* Feynman Recall Prompt */}
                  <div className="mb-4 rounded-xl border border-indigo-500/30 bg-gradient-to-r from-indigo-950/60 to-violet-950/50 p-4">
                    <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-indigo-300">
                      <HelpCircle className="h-3.5 w-3.5" />
                      Feynman Diagnostic Prompt — Teach It Back From Memory
                    </div>
                    <p className="text-sm font-medium leading-relaxed text-white">
                      {activeConcept.diagnosticPrompt}
                    </p>
                  </div>

                  <form onSubmit={handleEvaluate} className="space-y-3">
                    <textarea
                      rows={4}
                      value={studentAnswer}
                      onChange={(e) => setStudentAnswer(e.target.value)}
                      placeholder="Explain the mechanism, steps, and edge cases in your own words without peeking at your notes..."
                      className="w-full rounded-xl border border-slate-700/80 bg-[#070b18] p-4 text-sm leading-relaxed text-white placeholder-slate-500 transition focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                    />
                    {evalError && (
                      <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200">
                        {evalError}
                      </div>
                    )}
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <span className="text-[11px] text-slate-400">
                          Hybrid RAG (Vector + BM25) •{" "}
                          {studentAnswer.trim().split(/\s+/).filter(Boolean).length} words
                        </span>
                        <button
                          type="button"
                          onClick={fillDemoAttempt}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-slate-300 transition hover:border-indigo-500/40 hover:bg-slate-800"
                        >
                          <Wand2 className="h-3 w-3 text-indigo-400" />
                          Fill Demo Answer
                        </button>
                      </div>
                      <button
                        type="submit"
                        disabled={evaluating || studentAnswer.trim().length < 5}
                        className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-5 py-2.5 text-xs font-semibold text-white shadow-md shadow-indigo-600/25 transition hover:from-indigo-500 hover:to-violet-500 disabled:cursor-not-allowed disabled:opacity-45"
                      >
                        {evaluating ? (
                          <>
                            <Loader2 className="h-4 w-4 animate-spin" />
                            Retrieving Source &amp; Analyzing Gaps...
                          </>
                        ) : (
                          <>
                            Diagnose My Understanding
                            <ArrowRight className="h-4 w-4" />
                          </>
                        )}
                      </button>
                    </div>
                  </form>

                  {/* Attractive RAG Gap Analysis Output */}
                  {displayedFeedback && (
                    <div className="mt-6 space-y-4 border-t border-slate-800 pt-5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-sm font-bold text-white">
                          Knowledge Gap Analysis Report
                        </h3>
                        {displayedFeedback.telemetry && (
                          <div className="flex flex-wrap items-center gap-2">
                            {displayedFeedback.telemetry.confidence && (
                              <span
                                title={displayedFeedback.telemetry.confidence.reason}
                                className={`rounded-full border px-3 py-1 text-[11px] font-semibold ${
                                  displayedFeedback.telemetry.confidence.level === "high"
                                    ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-300"
                                    : displayedFeedback.telemetry.confidence.level === "medium"
                                      ? "border-amber-500/35 bg-amber-500/10 text-amber-300"
                                      : "border-rose-500/35 bg-rose-500/10 text-rose-300"
                                }`}
                              >
                                RAG Confidence: {displayedFeedback.telemetry.confidence.level.toUpperCase()} ({displayedFeedback.telemetry.confidence.score}%)
                              </span>
                            )}
                            <span className="rounded-full border border-indigo-500/25 bg-indigo-500/10 px-3 py-1 text-[11px] font-medium text-indigo-300">
                              {displayedFeedback.telemetry.topChunksCount} chunks •{" "}
                              {displayedFeedback.telemetry.hybridUsed
                                ? "Hybrid RRF (Vector + BM25)"
                                : "Vector Similarity"}{" "}
                              • Top match{" "}
                              {Math.round(displayedFeedback.telemetry.topSimilarity * 100)}%
                            </span>
                          </div>
                        )}
                      </div>

                      {displayedFeedback.telemetry?.confidence && (
                        <div className="rounded-xl border border-indigo-500/20 bg-indigo-950/30 px-3.5 py-2 text-[11px] text-indigo-200">
                          <strong>RAG Confidence Indicator:</strong>{" "}
                          {displayedFeedback.telemetry.confidence.reason}
                        </div>
                      )}

                      <p className="rounded-xl border border-slate-800 bg-[#070b18]/80 p-4 text-sm leading-relaxed text-slate-200">
                        {displayedFeedback.summary}
                      </p>

                      <div className="grid gap-3 md:grid-cols-2">
                        {displayedFeedback.misconceptions.length > 0 && (
                          <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4">
                            <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-rose-300">
                              <XCircle className="h-4 w-4" />
                              Misconceptions Detected
                            </div>
                            <ul className="list-disc space-y-1.5 pl-4 text-xs text-rose-100/90">
                              {displayedFeedback.misconceptions.map((m, i) => (
                                <li key={i}>{m}</li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {displayedFeedback.missingPoints.length > 0 && (
                          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4">
                            <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-amber-300">
                              <AlertTriangle className="h-4 w-4" />
                              Omitted Mechanisms / Blind Spots
                            </div>
                            <ul className="list-disc space-y-1.5 pl-4 text-xs text-amber-100/90">
                              {displayedFeedback.missingPoints.map((m, i) => (
                                <li key={i}>{m}</li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {displayedFeedback.strengths.length > 0 && (
                          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 md:col-span-2">
                            <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
                              <CheckCircle2 className="h-4 w-4" />
                              Verified Strengths
                            </div>
                            <ul className="list-disc space-y-1.5 pl-4 text-xs text-emerald-100/90">
                              {displayedFeedback.strengths.map((s, i) => (
                                <li key={i}>{s}</li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>

                      {/* Retrieved Source Citations */}
                      {displayedFeedback.citations.length > 0 && (
                        <div className="rounded-xl border border-slate-800 bg-[#070b18]/80">
                          <button
                            type="button"
                            onClick={() => setShowCitations((v) => !v)}
                            className="flex w-full items-center justify-between px-4 py-3 text-xs font-semibold text-slate-200 transition hover:text-white"
                          >
                            <span className="inline-flex items-center gap-2">
                              <BookMarked className="h-4 w-4 text-indigo-400" />
                              Ground-Truth Source Excerpts Used ({displayedFeedback.citations.length})
                            </span>
                            {showCitations ? (
                              <ChevronUp className="h-4 w-4 text-slate-400" />
                            ) : (
                              <ChevronDown className="h-4 w-4 text-slate-400" />
                            )}
                          </button>
                          {showCitations && (
                            <div className="space-y-2.5 border-t border-slate-800 p-3.5">
                              {displayedFeedback.citations.map((cit, citIdx) => {
                                const simPct = Math.round(cit.similarity * 100);
                                return (
                                  <div
                                    key={cit.chunkId}
                                    className="rounded-xl border border-slate-800/90 bg-[#0b1224] p-3.5 text-xs"
                                  >
                                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                                      <span className="font-semibold text-indigo-300">
                                        #{citIdx + 1} • Page {cit.pageNumber} — {cit.sectionTitle}
                                      </span>
                                      <div className="flex items-center gap-2 text-[11px] text-slate-400">
                                        <span>Vector {simPct}%</span>
                                        {typeof cit.bm25Score === "number" && (
                                          <span className="rounded-md border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 font-medium text-sky-300">
                                            BM25 {cit.bm25Score.toFixed(2)}
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                    <div className="mb-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                                      <div
                                        className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-violet-500"
                                        style={{ width: `${Math.min(100, Math.max(8, simPct))}%` }}
                                      />
                                    </div>
                                    <p className="leading-relaxed text-slate-300">{cit.excerpt}</p>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Socratic AI Remediation Tutor */}
              {showTutor && activeConcept && (
                <TutorPanel
                  documentId={activeDoc.document.id}
                  concept={activeConcept}
                  suggestedFollowUp={displayedFeedback?.followUp}
                />
              )}

              {/* AI Quiz Generator & Mock Exam Mode */}
              {showQuizOrExam && (
                <QuizExamStudio
                  key={`${activeDoc.document.id}-${activeSection}`}
                  documentId={activeDoc.document.id}
                  documentTitle={activeDoc.document.title}
                  initialMode={activeSection === "exam" ? "exam" : "quiz"}
                  onResultsSynced={(updatedOverview) => {
                    setDocuments((prev) =>
                      prev.map((d) =>
                        d.document.id === updatedOverview.document.id ? updatedOverview : d
                      )
                    );
                  }}
                />
              )}

              {/* AI Flashcards */}
              {showFlashcards && (
                <FlashcardsStudio
                  key={activeDoc.document.id}
                  documentId={activeDoc.document.id}
                  documentTitle={activeDoc.document.title}
                />
              )}

              {/* Smart Study Planner & Spaced Repetition System */}
              {showPlanner && (
                <PlannerRemindersPanel
                  key={activeDoc.document.id}
                  documentId={activeDoc.document.id}
                  documentTitle={activeDoc.document.title}
                  concepts={activeDoc.concepts}
                  onReviseConcept={(conceptId) => {
                    selectConcept(conceptId);
                    setActiveSection("diagnostic");
                  }}
                  onOverviewUpdated={(updatedOverview) => {
                    setDocuments((prev) =>
                      prev.map((d) =>
                        d.document.id === updatedOverview.document.id ? updatedOverview : d
                      )
                    );
                  }}
                />
              )}

              {/* Chat With PDF */}
              {showPdfChat && (
                <PdfChatPanel
                  key={activeDoc.document.id}
                  documentId={activeDoc.document.id}
                  documentTitle={activeDoc.document.title}
                />
              )}

              {/* Uploaded File / Source Viewer */}
              {showSourceViewer && (
                <SourceMaterialViewer
                  key={activeDoc.document.id}
                  documentId={activeDoc.document.id}
                  documentTitle={activeDoc.document.title}
                />
              )}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
