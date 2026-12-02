"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Compass,
  Flame,
  Grid3X3,
  Loader2,
  ShieldAlert,
  Sparkles,
  Timer,
} from "lucide-react";
import type {
  ConceptNode,
  ExamStrategyReport,
  GapStatus,
  SyllabusCoverageReport,
} from "@/lib/types";

interface ExamAnalyticsPanelProps {
  documentId: string;
  documentTitle: string;
  concepts: ConceptNode[];
  onSelectConcept: (conceptId: string) => void;
}

function getHeatCellClasses(score: number, untested: boolean): string {
  if (untested) {
    return "border-slate-700/80 bg-slate-800/70 text-slate-400";
  }
  if (score >= 80) {
    return "border-emerald-500/40 bg-emerald-500/20 text-emerald-200";
  }
  if (score >= 55) {
    return "border-amber-500/40 bg-amber-500/20 text-amber-200";
  }
  return "border-rose-500/45 bg-rose-500/25 text-rose-200";
}

function getConceptHeatMetrics(concept: ConceptNode) {
  const untested = concept.attemptsCount === 0;
  const mastery = untested ? 0 : concept.masteryScore;
  const accuracy = untested
    ? 0
    : concept.status === "misconception"
      ? Math.max(10, mastery - 20)
      : Math.min(100, mastery + 10);
  const completeness = untested
    ? 0
    : (concept.lastMissingPoints?.length ?? 0) > 0
      ? Math.max(20, 90 - (concept.lastMissingPoints?.length ?? 0) * 18)
      : mastery;
  const examSafety = untested
    ? 0
    : concept.status === "mastered"
      ? 95
      : concept.status === "omission"
        ? 55
        : concept.status === "surface"
          ? 40
          : 20;

  return { untested, mastery, accuracy, completeness, examSafety };
}

const STATUS_LABEL: Record<GapStatus, string> = {
  mastered: "Mastered",
  omission: "Blind Spot",
  misconception: "Misconception",
  surface: "Surface",
  untested: "Untested",
};

export function ExamAnalyticsPanel({
  documentId,
  documentTitle,
  concepts,
  onSelectConcept,
}: ExamAnalyticsPanelProps) {
  const [syllabusText, setSyllabusText] = useState("");
  const [syllabusReport, setSyllabusReport] = useState<SyllabusCoverageReport | null>(null);
  const [loadingSyllabus, setLoadingSyllabus] = useState(false);
  const [syllabusError, setSyllabusError] = useState<string | null>(null);

  const [strategyReport, setStrategyReport] = useState<ExamStrategyReport | null>(null);
  const [loadingStrategy, setLoadingStrategy] = useState(false);
  const [strategyError, setStrategyError] = useState<string | null>(null);

  async function runSyllabusCheck() {
    setLoadingSyllabus(true);
    setSyllabusError(null);
    try {
      const res = await fetch("/api/study-kit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          documentId,
          mode: "syllabus",
          syllabusText: syllabusText.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to analyze syllabus coverage.");
      setSyllabusReport(data.syllabus ?? null);
    } catch (err) {
      setSyllabusError(
        err instanceof Error ? err.message : "Failed to analyze syllabus coverage."
      );
    } finally {
      setLoadingSyllabus(false);
    }
  }

  async function runExamStrategy() {
    setLoadingStrategy(true);
    setStrategyError(null);
    try {
      const res = await fetch("/api/study-kit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ documentId, mode: "strategy" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to build exam strategy.");
      setStrategyReport(data.strategy ?? null);
    } catch (err) {
      setStrategyError(
        err instanceof Error ? err.message : "Failed to build exam strategy."
      );
    } finally {
      setLoadingStrategy(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* 1. Knowledge Gap Heatmap */}
      <div className="rounded-2xl border border-indigo-500/25 bg-[#0b1224]/95 p-6 shadow-xl shadow-indigo-950/30 backdrop-blur">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-rose-500/25 to-amber-500/25 text-amber-300 ring-1 ring-amber-500/35">
              <Grid3X3 className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">Knowledge Gap Heatmap</h3>
              <p className="text-[11px] text-slate-400">
                Multi-dimensional mastery matrix across concepts — click any row to drill down
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 text-[10px] font-semibold">
            <span className="rounded-full border border-emerald-500/35 bg-emerald-500/15 px-2 py-0.5 text-emerald-300">
              80–100% Strong
            </span>
            <span className="rounded-full border border-amber-500/35 bg-amber-500/15 px-2 py-0.5 text-amber-300">
              55–79% Partial
            </span>
            <span className="rounded-full border border-rose-500/40 bg-rose-500/20 px-2 py-0.5 text-rose-300">
              &lt;55% High Risk
            </span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[600px] border-separate border-spacing-y-2 text-left text-xs">
            <thead>
              <tr className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                <th className="px-3 py-1">Extracted Concept</th>
                <th className="px-2 py-1 text-center">Status</th>
                <th className="px-2 py-1 text-center">Mastery</th>
                <th className="px-2 py-1 text-center">Accuracy</th>
                <th className="px-2 py-1 text-center">Completeness</th>
                <th className="px-2 py-1 text-center">Exam Safety</th>
              </tr>
            </thead>
            <tbody>
              {concepts.map((concept) => {
                const m = getConceptHeatMetrics(concept);
                return (
                  <tr
                    key={concept.id}
                    onClick={() => onSelectConcept(concept.id)}
                    className="cursor-pointer transition hover:opacity-95"
                  >
                    <td className="rounded-l-xl border-y border-l border-slate-800 bg-[#070b18] px-3 py-2.5 font-semibold text-slate-100">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate">{concept.title}</span>
                        <span className="shrink-0 text-[10px] uppercase text-slate-500">
                          {concept.difficulty}
                        </span>
                      </div>
                    </td>
                    <td className="border-y border-slate-800 bg-[#070b18] px-2 py-2 text-center text-[11px] font-medium text-slate-300">
                      {STATUS_LABEL[concept.status]}
                    </td>
                    {[m.mastery, m.accuracy, m.completeness, m.examSafety].map(
                      (val, idx) => (
                        <td
                          key={idx}
                          className={`border-y border-slate-800 bg-[#070b18] px-1.5 py-1.5 text-center ${
                            idx === 3 ? "rounded-r-xl border-r" : ""
                          }`}
                        >
                          <div
                            className={`rounded-lg border py-1.5 font-bold tabular-nums ${getHeatCellClasses(
                              val,
                              m.untested
                            )}`}
                          >
                            {m.untested ? "—" : `${val}%`}
                          </div>
                        </td>
                      )
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* 2. AI Syllabus Coverage & 3. Personalized Exam Strategy */}
      <div className="grid gap-5 xl:grid-cols-12">
        {/* AI Syllabus Coverage */}
        <div className="rounded-2xl border border-indigo-500/25 bg-[#0b1224]/95 p-6 shadow-xl shadow-indigo-950/30 backdrop-blur xl:col-span-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-blue-600 text-white shadow-md shadow-indigo-600/20">
                <ClipboardCheck className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-white">AI Syllabus Coverage</h3>
                <p className="text-[11px] text-slate-400">
                  Verify how well your notes cover your exam syllabus via Hybrid RAG
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={loadingSyllabus}
              onClick={() => void runSyllabusCheck()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:from-indigo-500 hover:to-violet-500 disabled:opacity-50"
            >
              {loadingSyllabus ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Scanning...
                </>
              ) : (
                <>
                  <Sparkles className="h-3.5 w-3.5" />
                  Analyze Coverage
                </>
              )}
            </button>
          </div>

          <textarea
            rows={3}
            value={syllabusText}
            onChange={(e) => setSyllabusText(e.target.value)}
            placeholder="Optional: Paste your syllabus topics (one per line) to check coverage against your uploaded notes. Leave blank to audit all auto-extracted topics."
            className="mb-3 w-full rounded-xl border border-slate-700/80 bg-[#070b18] p-3 text-xs text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
          />

          {syllabusError && (
            <div className="mb-3 rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 text-xs text-rose-200">
              {syllabusError}
            </div>
          )}

          {syllabusReport && (
            <div className="space-y-3">
              <div className="flex items-center justify-between rounded-xl border border-indigo-500/30 bg-indigo-950/35 px-4 py-3">
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-indigo-300">
                    Syllabus Coverage Score
                  </div>
                  <div className="text-2xl font-extrabold text-white">
                    {Math.round(syllabusReport.overallCoveragePercent)}%
                  </div>
                </div>
                <p className="max-w-xs text-right text-xs text-slate-300">
                  {syllabusReport.summary}
                </p>
              </div>

              <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
                {syllabusReport.items.map((item, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl border border-slate-800 bg-[#070b18] p-3 text-xs"
                  >
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <span className="font-bold text-white">{item.topic}</span>
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase ${
                          item.status === "covered"
                            ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-300"
                            : item.status === "partial"
                              ? "border-amber-500/35 bg-amber-500/10 text-amber-300"
                              : "border-rose-500/35 bg-rose-500/10 text-rose-300"
                        }`}
                      >
                        {item.status} ({item.coverageScore}%)
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400">{item.note}</p>
                    {item.matchedPage && (
                      <div className="mt-1 text-[10px] text-indigo-300">
                        Matched: Page {item.matchedPage}
                        {item.matchedSection ? ` — ${item.matchedSection}` : ""}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Personalized Exam Strategy */}
        <div className="rounded-2xl border border-indigo-500/25 bg-[#0b1224]/95 p-6 shadow-xl shadow-indigo-950/30 backdrop-blur xl:col-span-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-purple-600 text-white shadow-md shadow-violet-600/20">
                <Compass className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-white">Personalized Exam Strategy</h3>
                <p className="text-[11px] text-slate-400">
                  Custom high-ROI attack plan for &ldquo;{documentTitle}&rdquo;
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={loadingStrategy}
              onClick={() => void runExamStrategy()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:from-violet-500 hover:to-indigo-500 disabled:opacity-50"
            >
              {loadingStrategy ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Building...
                </>
              ) : (
                <>
                  <Flame className="h-3.5 w-3.5" />
                  Build Exam Strategy
                </>
              )}
            </button>
          </div>

          {strategyError && (
            <div className="mb-3 rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 text-xs text-rose-200">
              {strategyError}
            </div>
          )}

          {!strategyReport ? (
            <div className="rounded-2xl border border-dashed border-slate-700/80 bg-[#070b18]/70 p-7 text-center">
              <p className="text-xs font-semibold text-white">
                Generate Your Custom Exam-Day Playbook
              </p>
              <p className="mx-auto mt-1 max-w-sm text-[11px] text-slate-400">
                Combines your concept mastery, logged misconceptions, and blind spots into prioritized high-ROI actions and mistake-avoidance rules.
              </p>
            </div>
          ) : (
            <div className="space-y-3.5 text-xs">
              <div className="rounded-xl border border-emerald-500/25 bg-emerald-950/25 p-3.5">
                <div className="mb-1 flex items-center justify-between">
                  <span className="font-bold text-emerald-300">Readiness Verdict</span>
                  <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold text-emerald-200">
                    {strategyReport.targetScoreGain}
                  </span>
                </div>
                <p className="leading-relaxed text-slate-200">
                  {strategyReport.readinessVerdict}
                </p>
              </div>

              <div>
                <div className="mb-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-indigo-300">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  High-ROI Focus Topics
                </div>
                <div className="space-y-2">
                  {strategyReport.topFocusTopics.map((topic, idx) => {
                    const matched = concepts.find((c) =>
                      c.title.toLowerCase().includes(topic.conceptTitle.toLowerCase())
                    );
                    return (
                      <div
                        key={idx}
                        className="rounded-xl border border-slate-800 bg-[#070b18] p-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-white">{topic.conceptTitle}</span>
                          {matched && (
                            <button
                              type="button"
                              onClick={() => onSelectConcept(matched.id)}
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-300 hover:text-indigo-200"
                            >
                              Practice <ArrowRight className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                        <p className="mt-1 text-[11px] text-slate-400">{topic.whyItMatters}</p>
                        <p className="mt-1 text-[11px] font-medium text-indigo-200">
                          Action: {topic.action}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-rose-500/25 bg-rose-500/10 p-3">
                  <div className="mb-1.5 flex items-center gap-1.5 font-bold text-rose-300">
                    <ShieldAlert className="h-3.5 w-3.5" />
                    Mistake Avoidance
                  </div>
                  <ul className="list-disc space-y-1 pl-4 text-[11px] text-rose-100/90">
                    {strategyReport.mistakeAvoidanceRules.map((r, i) => (
                      <li key={i}>{r}</li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-xl border border-amber-500/25 bg-amber-500/10 p-3">
                  <div className="mb-1.5 flex items-center gap-1.5 font-bold text-amber-300">
                    <Timer className="h-3.5 w-3.5" />
                    Exam-Day Pacing
                  </div>
                  <ul className="list-disc space-y-1 pl-4 text-[11px] text-amber-100/90">
                    {strategyReport.examDayTimePlan.map((step, i) => (
                      <li key={i}>{step}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Subtle Automatic Concept Extraction Callout */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-indigo-500/20 bg-indigo-950/25 px-4 py-2.5 text-[11px] text-indigo-200">
        <span className="flex items-center gap-2">
          <AlertTriangle className="h-3.5 w-3.5 text-indigo-400" />
          <strong>Automatic Concept Extraction Active:</strong> {concepts.length} exam concepts and prerequisite links were automatically extracted from your uploaded chunks.
        </span>
      </div>
    </div>
  );
}
