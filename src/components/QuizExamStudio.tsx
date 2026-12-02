"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Award,
  CheckCircle2,
  Clock,
  FileDown,
  HelpCircle,
  Loader2,
  Play,
  RefreshCw,
  SkipForward,
  Sparkles,
  Timer,
  TrendingUp,
  XCircle,
} from "lucide-react";
import { downloadExamReportPdf } from "@/lib/pdf-report";
import type { DocumentOverview, QuizQuestion } from "@/lib/types";

interface QuizExamStudioProps {
  documentId: string;
  documentTitle: string;
  initialMode?: "quiz" | "exam";
  onResultsSynced?: (overview: DocumentOverview) => void;
}

type DifficultyTier = "foundational" | "intermediate" | "advanced";

const DIFF_ORDER: DifficultyTier[] = ["foundational", "intermediate", "advanced"];

const DIFF_BADGE: Record<DifficultyTier, string> = {
  foundational: "border-sky-500/35 bg-sky-500/10 text-sky-300",
  intermediate: "border-amber-500/35 bg-amber-500/10 text-amber-300",
  advanced: "border-rose-500/35 bg-rose-500/10 text-rose-300",
};

function stepDifficulty(current: DifficultyTier, direction: 1 | -1): DifficultyTier {
  const idx = DIFF_ORDER.indexOf(current);
  const nextIdx = Math.min(DIFF_ORDER.length - 1, Math.max(0, idx + direction));
  return DIFF_ORDER[nextIdx];
}

function pickNextAdaptiveQuestion(
  pool: QuizQuestion[],
  usedIds: Set<string>,
  targetDiff: DifficultyTier
): QuizQuestion | null {
  const unused = pool.filter((q) => !usedIds.has(q.id));
  if (unused.length === 0) return null;

  const exact = unused.find((q) => (q.difficulty ?? "intermediate") === targetDiff);
  if (exact) return exact;

  // Fallback to closest difficulty tier
  const targetIdx = DIFF_ORDER.indexOf(targetDiff);
  unused.sort((a, b) => {
    const aDist = Math.abs(DIFF_ORDER.indexOf(a.difficulty ?? "intermediate") - targetIdx);
    const bDist = Math.abs(DIFF_ORDER.indexOf(b.difficulty ?? "intermediate") - targetIdx);
    return aDist - bDist;
  });
  return unused[0];
}

function computeExamStats(
  deliveredQuestions: QuizQuestion[],
  answers: Record<string, number | null>,
  positiveMarks: number,
  negativeMarks: number
) {
  let correct = 0;
  let wrong = 0;
  let skipped = 0;

  const byDifficulty: Record<DifficultyTier, { total: number; correct: number }> = {
    foundational: { total: 0, correct: 0 },
    intermediate: { total: 0, correct: 0 },
    advanced: { total: 0, correct: 0 },
  };

  const items: {
    question: string;
    conceptTitle: string;
    difficulty: DifficultyTier;
    selectedOption: string | null;
    correctOption: string;
    isCorrect: boolean;
    isSkipped: boolean;
    marksDelta: number;
    explanation: string;
    pageNumber: number;
    sectionTitle: string;
  }[] = [];

  for (const q of deliveredQuestions) {
    const chosen = answers[q.id];
    const diff: DifficultyTier = q.difficulty ?? "intermediate";
    byDifficulty[diff].total += 1;

    const isSkipped = chosen === undefined || chosen === null;
    const isCorrect = !isSkipped && chosen === q.correctIndex;

    let marksDelta = 0;
    if (isSkipped) {
      skipped += 1;
    } else if (isCorrect) {
      correct += 1;
      byDifficulty[diff].correct += 1;
      marksDelta = positiveMarks;
    } else {
      wrong += 1;
      marksDelta = -negativeMarks;
    }

    items.push({
      question: q.question,
      conceptTitle: q.conceptTitle,
      difficulty: diff,
      selectedOption: typeof chosen === "number" ? q.options[chosen] ?? null : null,
      correctOption: q.options[q.correctIndex] ?? "",
      isCorrect,
      isSkipped,
      marksDelta,
      explanation: q.explanation,
      pageNumber: q.pageNumber,
      sectionTitle: q.sectionTitle,
    });
  }

  const total = deliveredQuestions.length;
  const maxScore = total * positiveMarks;
  const netScore = correct * positiveMarks - wrong * negativeMarks;
  const accuracyPercent = total > 0 ? Math.round((correct / total) * 100) : 0;

  return {
    total,
    correct,
    wrong,
    skipped,
    maxScore,
    netScore,
    accuracyPercent,
    gapPercent: total > 0 ? 100 - accuracyPercent : 0,
    byDifficulty,
    items,
  };
}

export function QuizExamStudio({
  documentId,
  documentTitle,
  initialMode = "quiz",
  onResultsSynced,
}: QuizExamStudioProps) {
  const [mode, setMode] = useState<"quiz" | "exam">(initialMode);
  const [pool, setPool] = useState<QuizQuestion[]>([]);
  const [deliveredQuestions, setDeliveredQuestions] = useState<QuizQuestion[]>([]);
  const [examLimit, setExamLimit] = useState(6);
  const [positiveMarks, setPositiveMarks] = useState(4);
  const [negativeMarks, setNegativeMarks] = useState(1);

  // Adaptive exam step state
  const [currentDifficulty, setCurrentDifficulty] = useState<DifficultyTier>("intermediate");
  const [pendingOption, setPendingOption] = useState<number | null>(null);
  const [answers, setAnswers] = useState<Record<string, number | null>>({});

  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [syncedMessage, setSyncedMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);

  const answersRef = useRef<Record<string, number | null>>({});
  const deliveredRef = useRef<QuizQuestion[]>([]);
  const syncedOnceRef = useRef(false);

  const syncResultsToDashboard = useCallback(
    async (
      targetMode: "quiz" | "exam",
      qs: QuizQuestion[],
      ans: Record<string, number | null>
    ) => {
      if (qs.length === 0 || syncedOnceRef.current) return;
      syncedOnceRef.current = true;
      setSyncing(true);
      try {
        const items = qs.map((q) => {
          const chosenIdx = ans[q.id];
          const selectedOption =
            typeof chosenIdx === "number" ? q.options[chosenIdx] ?? null : null;
          const correctOption = q.options[q.correctIndex] ?? "";
          const isCorrect = typeof chosenIdx === "number" && chosenIdx === q.correctIndex;
          return {
            conceptTitle: q.conceptTitle,
            question: q.question,
            selectedOption,
            correctOption,
            isCorrect,
            explanation: q.explanation,
            pageNumber: q.pageNumber,
            sectionTitle: q.sectionTitle,
          };
        });

        const res = await fetch("/api/quiz-results", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            documentId,
            mode: targetMode,
            items,
          }),
        });
        const data = await res.json();
        if (res.ok && data.overview) {
          onResultsSynced?.(data.overview as DocumentOverview);
          const wrongCount = items.filter((i) => !i.isCorrect).length;
          setSyncedMessage(
            wrongCount > 0
              ? `Synced ${wrongCount} missed question(s) across ${data.syncedConcepts} topic(s) into Knowledge Gaps & 1-day Spaced Repetition.`
              : `All ${items.length} answers verified! Updated ${data.syncedConcepts} mastered topic(s) & advanced Spaced Repetition intervals.`
          );
        }
      } catch {
        syncedOnceRef.current = false;
      } finally {
        setSyncing(false);
      }
    },
    [documentId, onResultsSynced]
  );

  useEffect(() => {
    if (mode !== "exam" || submitted || secondsLeft === null) return;
    const timer = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev === null) return null;
        if (prev <= 1) {
          setSubmitted(true);
          void syncResultsToDashboard("exam", deliveredRef.current, answersRef.current);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [mode, submitted, secondsLeft, syncResultsToDashboard]);

  async function generateQuestions(targetMode: "quiz" | "exam") {
    setMode(targetMode);
    setLoading(true);
    setError(null);
    setSubmitted(false);
    setSyncedMessage(null);
    setPendingOption(null);
    syncedOnceRef.current = false;
    answersRef.current = {};
    deliveredRef.current = [];
    setAnswers({});
    setSecondsLeft(null);

    try {
      const res = await fetch("/api/study-kit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ documentId, mode: targetMode }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to generate questions.");

      const loadedPool: QuizQuestion[] = data.questions ?? [];
      setPool(loadedPool);

      if (targetMode === "exam") {
        const startDiff: DifficultyTier = data.startingDifficulty ?? "intermediate";
        const limit = data.examQuestionLimit ?? 6;
        setCurrentDifficulty(startDiff);
        setExamLimit(limit);
        setPositiveMarks(data.positiveMarks ?? 4);
        setNegativeMarks(data.negativeMarks ?? 1);
        const first = pickNextAdaptiveQuestion(loadedPool, new Set(), startDiff);
        const initialDelivered = first ? [first] : [];
        deliveredRef.current = initialDelivered;
        setDeliveredQuestions(initialDelivered);
        setSecondsLeft((data.durationMinutes ?? 8) * 60);
      } else {
        deliveredRef.current = loadedPool;
        setDeliveredQuestions(loadedPool);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to generate questions.");
    } finally {
      setLoading(false);
    }
  }

  function pickPracticeOption(questionId: string, optionIndex: number) {
    const updated = { ...answersRef.current, [questionId]: optionIndex };
    answersRef.current = updated;
    setAnswers(updated);
  }

  async function submitAdaptiveStep(chosenIdx: number | null) {
    const activeQ = deliveredQuestions[deliveredQuestions.length - 1];
    if (!activeQ) return;

    const updatedAnswers = { ...answersRef.current, [activeQ.id]: chosenIdx };
    answersRef.current = updatedAnswers;
    setAnswers(updatedAnswers);
    setPendingOption(null);

    const isCorrect = typeof chosenIdx === "number" && chosenIdx === activeQ.correctIndex;
    const nextDiff = stepDifficulty(activeQ.difficulty ?? currentDifficulty, isCorrect ? 1 : -1);
    setCurrentDifficulty(nextDiff);

    const usedIds = new Set(deliveredQuestions.map((q) => q.id));
    if (deliveredQuestions.length >= examLimit || usedIds.size >= pool.length) {
      setSubmitted(true);
      await syncResultsToDashboard("exam", deliveredQuestions, updatedAnswers);
      return;
    }

    const nextQ = pickNextAdaptiveQuestion(pool, usedIds, nextDiff);
    if (!nextQ) {
      setSubmitted(true);
      await syncResultsToDashboard("exam", deliveredQuestions, updatedAnswers);
      return;
    }

    const nextDelivered = [...deliveredQuestions, nextQ];
    deliveredRef.current = nextDelivered;
    setDeliveredQuestions(nextDelivered);
  }

  async function handleFinishEarly() {
    setSubmitted(true);
    await syncResultsToDashboard(mode, deliveredQuestions, answersRef.current);
  }

  // Post-Exam Detailed Stats (with Negative Marking)
  const examStats = useMemo(
    () => computeExamStats(deliveredQuestions, answers, positiveMarks, negativeMarks),
    [deliveredQuestions, answers, positiveMarks, negativeMarks]
  );

  const formatTimer = (secs: number) => {
    const mins = Math.floor(secs / 60);
    const rem = secs % 60;
    return `${String(mins).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
  };

  const activeExamQuestion =
    mode === "exam" && !submitted
      ? deliveredQuestions[deliveredQuestions.length - 1] ?? null
      : null;

  return (
    <div className="animate-fade-up rounded-2xl border border-indigo-500/25 bg-[#0b1224]/95 p-6 shadow-xl shadow-indigo-950/30 backdrop-blur">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-blue-600 text-white shadow-md shadow-indigo-600/25">
            {mode === "exam" ? <Timer className="h-5 w-5" /> : <HelpCircle className="h-5 w-5" />}
          </div>
          <div>
            <h2 className="text-base font-bold text-white">
              {mode === "exam" ? "Adaptive Mock Examination" : "AI Quiz Generator"}
            </h2>
            <p className="text-xs text-slate-400">
              {mode === "exam"
                ? `Auto-adjusts difficulty from weak concepts • +${positiveMarks} / -${negativeMarks} negative marking`
                : `RAG-generated practice quiz from "${documentTitle}"`}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={loading}
            onClick={() => void generateQuestions("quiz")}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
              mode === "quiz" && deliveredQuestions.length > 0
                ? "bg-indigo-600 text-white"
                : "border border-indigo-500/30 bg-indigo-500/10 text-indigo-200 hover:bg-indigo-500/20"
            }`}
          >
            {loading && mode === "quiz" ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" />
            )}
            Generate Practice Quiz
          </button>

          <button
            type="button"
            disabled={loading}
            onClick={() => void generateQuestions("exam")}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
              mode === "exam" && deliveredQuestions.length > 0
                ? "bg-gradient-to-r from-violet-600 to-indigo-600 text-white shadow-md shadow-violet-600/25"
                : "border border-violet-500/30 bg-violet-500/10 text-violet-200 hover:bg-violet-500/20"
            }`}
          >
            {loading && mode === "exam" ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Play className="h-3.5 w-3.5" />
            )}
            Start Adaptive Mock Exam
          </button>
        </div>
      </div>

      {error && (
        <div className="mb-4 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
          {error}
        </div>
      )}

      {/* Adaptive Mock Exam Status Bar */}
      {mode === "exam" && secondsLeft !== null && deliveredQuestions.length > 0 && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-violet-500/30 bg-violet-950/35 px-4 py-3">
          <div className="flex flex-wrap items-center gap-3 text-xs font-semibold text-violet-200">
            <span className="inline-flex items-center gap-1.5">
              <Clock className="h-4 w-4 text-violet-400" />
              {submitted ? "Adaptive Exam Finished" : "Adaptive Exam Live"}
            </span>
            <span className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] text-emerald-300">
              +{positiveMarks} Correct
            </span>
            <span className="rounded-md border border-rose-500/30 bg-rose-500/10 px-2 py-0.5 text-[10px] text-rose-300">
              -{negativeMarks} Wrong
            </span>
            <span className="rounded-md border border-slate-700 bg-slate-900 px-2 py-0.5 text-[10px] text-slate-300">
              0 Skip
            </span>
          </div>

          <div className="flex items-center gap-3">
            <span className="text-xs text-slate-300">
              Question {deliveredQuestions.length} / {examLimit}
            </span>
            <span
              className={`rounded-lg px-3 py-1 font-mono text-sm font-bold ${
                secondsLeft < 60 && !submitted
                  ? "bg-rose-500/20 text-rose-300"
                  : "bg-slate-900 text-indigo-200"
              }`}
            >
              {formatTimer(secondsLeft)}
            </span>
          </div>
        </div>
      )}

      {/* Empty State */}
      {deliveredQuestions.length === 0 && !loading ? (
        <div className="rounded-2xl border border-dashed border-slate-700/80 bg-[#070b18]/70 p-8 text-center">
          <p className="text-sm font-semibold text-white">
            Adaptive Mock Examination &amp; Practice Quiz
          </p>
          <p className="mx-auto mt-1 max-w-lg text-xs leading-relaxed text-slate-400">
            <strong>Start Adaptive Mock Exam</strong> targets your weak concepts, adjusts question difficulty live based on your answers, applies{" "}
            <strong>+{positiveMarks} / -{negativeMarks} negative marking</strong>, and generates a detailed post-exam PDF report.
          </p>
        </div>
      ) : null}

      {/* Adaptive Mock Exam Live Single-Question Stepper */}
      {mode === "exam" && activeExamQuestion && !submitted && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs">
              <TrendingUp className="h-4 w-4 text-indigo-400" />
              <span className="text-slate-300">Adaptive Level:</span>
              <span
                className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                  DIFF_BADGE[activeExamQuestion.difficulty ?? currentDifficulty]
                }`}
              >
                {activeExamQuestion.difficulty ?? currentDifficulty}
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              {deliveredQuestions.map((dq, idx) => {
                const ans = answers[dq.id];
                const isDone = idx < deliveredQuestions.length - 1;
                const ok = typeof ans === "number" && ans === dq.correctIndex;
                return (
                  <span
                    key={dq.id}
                    className={`flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-bold ${
                      !isDone
                        ? "bg-indigo-600 text-white ring-2 ring-indigo-400/50"
                        : ans === null || ans === undefined
                          ? "bg-slate-700 text-slate-300"
                          : ok
                            ? "bg-emerald-500/25 text-emerald-300"
                            : "bg-rose-500/25 text-rose-300"
                    }`}
                  >
                    {idx + 1}
                  </span>
                );
              })}
            </div>
          </div>

          <div className="rounded-2xl border border-indigo-500/25 bg-[#070b18]/90 p-5">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <span className="font-semibold text-indigo-300">
                Question {deliveredQuestions.length} • Target Weak Topic: {activeExamQuestion.conceptTitle}
              </span>
              <span className="rounded-full border border-slate-700 bg-slate-900 px-2.5 py-0.5 text-slate-400">
                Page {activeExamQuestion.pageNumber} — {activeExamQuestion.sectionTitle}
              </span>
            </div>

            <p className="mb-4 text-sm font-semibold leading-relaxed text-white">
              {activeExamQuestion.question}
            </p>

            <div className="grid gap-2.5 sm:grid-cols-2">
              {activeExamQuestion.options.map((opt, optIdx) => {
                const isPicked = pendingOption === optIdx;
                return (
                  <button
                    key={optIdx}
                    type="button"
                    onClick={() => setPendingOption(optIdx)}
                    className={`flex items-start gap-2 rounded-xl border px-3.5 py-3 text-left text-xs transition ${
                      isPicked
                        ? "border-indigo-400 bg-indigo-500/20 text-white ring-1 ring-indigo-500/40"
                        : "border-slate-800 bg-slate-900/70 text-slate-200 hover:border-indigo-500/40"
                    }`}
                  >
                    <span className="mt-0.5 font-bold text-indigo-300">
                      {String.fromCharCode(65 + optIdx)}.
                    </span>
                    <span className="flex-1">{opt}</span>
                  </button>
                );
              })}
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-4">
              <button
                type="button"
                onClick={() => void submitAdaptiveStep(null)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-300 transition hover:bg-slate-800"
              >
                <SkipForward className="h-3.5 w-3.5" />
                Skip (0 Marks — Avoid -{negativeMarks})
              </button>

              <div className="flex items-center gap-2">
                {deliveredQuestions.length > 1 && (
                  <button
                    type="button"
                    onClick={() => void handleFinishEarly()}
                    className="rounded-xl border border-slate-700 px-3 py-2 text-xs font-medium text-slate-400 hover:text-white"
                  >
                    End Exam Now
                  </button>
                )}
                <button
                  type="button"
                  disabled={pendingOption === null}
                  onClick={() => void submitAdaptiveStep(pendingOption)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-2 text-xs font-semibold text-white shadow-md shadow-indigo-600/25 transition hover:from-indigo-500 hover:to-violet-500 disabled:opacity-45"
                >
                  {deliveredQuestions.length >= examLimit
                    ? "Submit & Generate Exam Report"
                    : "Lock Answer & Adapt Next"}
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Detailed Post-Exam / Post-Quiz Report */}
      {submitted && deliveredQuestions.length > 0 && (
        <div className="space-y-5">
          <div
            className={`space-y-4 rounded-2xl border p-5 ${
              examStats.wrong > 0 || examStats.skipped > 0
                ? "border-amber-500/35 bg-gradient-to-r from-rose-950/35 via-amber-950/25 to-indigo-950/40"
                : "border-emerald-500/35 bg-gradient-to-r from-emerald-950/45 to-indigo-950/45"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div
                  className={`flex h-12 w-12 items-center justify-center rounded-2xl ${
                    examStats.wrong > 0
                      ? "bg-amber-500/20 text-amber-300"
                      : "bg-emerald-500/20 text-emerald-300"
                  }`}
                >
                  {examStats.wrong > 0 ? (
                    <AlertTriangle className="h-6 w-6" />
                  ) : (
                    <Award className="h-6 w-6" />
                  )}
                </div>
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-indigo-200">
                    Detailed Post-{mode === "exam" ? "Exam" : "Quiz"} Report
                  </div>
                  <div className="text-2xl font-extrabold text-white">
                    {mode === "exam"
                      ? `${examStats.netScore} / ${examStats.maxScore} Marks`
                      : `${examStats.accuracyPercent}% Score`}{" "}
                    <span className="text-sm font-semibold text-rose-300">
                      ({examStats.gapPercent}% Knowledge Gap)
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {mode === "exam" && (
                  <button
                    type="button"
                    onClick={() =>
                      void downloadExamReportPdf({
                        documentTitle,
                        totalQuestions: examStats.total,
                        correctCount: examStats.correct,
                        wrongCount: examStats.wrong,
                        skippedCount: examStats.skipped,
                        positiveMarks,
                        negativeMarks,
                        netScore: examStats.netScore,
                        maxScore: examStats.maxScore,
                        accuracyPercent: examStats.accuracyPercent,
                        items: examStats.items,
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-400/40 bg-indigo-500/15 px-3.5 py-2 text-xs font-semibold text-indigo-200 transition hover:bg-indigo-500/25"
                  >
                    <FileDown className="h-3.5 w-3.5" />
                    Download Post-Exam PDF
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void generateQuestions(mode)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-indigo-500"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Retake {mode === "exam" ? "Adaptive Exam" : "Quiz"}
                </button>
              </div>
            </div>

            {/* Score & Negative Marking Metrics */}
            <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
              <div className="rounded-xl border border-slate-800 bg-[#070b18]/85 p-3">
                <div className="text-[10px] text-slate-400">Accuracy</div>
                <div className="mt-0.5 text-lg font-extrabold text-white">
                  {examStats.accuracyPercent}%
                </div>
                <div className="text-[10px] text-emerald-300">
                  {examStats.correct} correct (+{examStats.correct * positiveMarks})
                </div>
              </div>
              <div className="rounded-xl border border-slate-800 bg-[#070b18]/85 p-3">
                <div className="text-[10px] text-slate-400">Negative Penalty</div>
                <div className="mt-0.5 text-lg font-extrabold text-rose-300">
                  {mode === "exam" ? `-${examStats.wrong * negativeMarks}` : "N/A"}
                </div>
                <div className="text-[10px] text-rose-300/80">
                  {examStats.wrong} incorrect • {examStats.skipped} skipped
                </div>
              </div>
              {DIFF_ORDER.map((tier) => {
                const stat = examStats.byDifficulty[tier];
                if (stat.total === 0 && tier === "advanced") return null;
                return (
                  <div
                    key={tier}
                    className="rounded-xl border border-slate-800 bg-[#070b18]/85 p-3"
                  >
                    <div className="text-[10px] capitalize text-slate-400">{tier} Tier</div>
                    <div className="mt-0.5 text-lg font-extrabold text-indigo-200">
                      {stat.correct} / {stat.total}
                    </div>
                    <div className="text-[10px] text-slate-500">adapted questions</div>
                  </div>
                );
              })}
            </div>

            {syncing ? (
              <div className="flex items-center gap-2 text-xs text-indigo-200">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Updating Knowledge Gap Map, Heatmap &amp; Spaced Repetition schedule...
              </div>
            ) : syncedMessage ? (
              <div className="rounded-xl border border-indigo-500/30 bg-[#070b18]/75 px-3.5 py-2 text-xs text-indigo-200">
                {syncedMessage}
              </div>
            ) : null}
          </div>

          {/* Question-by-Question Review */}
          <div className="space-y-3">
            {examStats.items.map((item, idx) => (
              <div
                key={idx}
                className="rounded-2xl border border-slate-800 bg-[#070b18]/90 p-4 text-xs"
              >
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-white">Q{idx + 1}</span>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${
                        DIFF_BADGE[item.difficulty as DifficultyTier]
                      }`}
                    >
                      {item.difficulty}
                    </span>
                    <span className="font-semibold text-indigo-300">{item.conceptTitle}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    {mode === "exam" && (
                      <span
                        className={`rounded-md px-2 py-0.5 font-bold ${
                          item.marksDelta > 0
                            ? "bg-emerald-500/15 text-emerald-300"
                            : item.marksDelta < 0
                              ? "bg-rose-500/15 text-rose-300"
                              : "bg-slate-800 text-slate-400"
                        }`}
                      >
                        {item.marksDelta > 0 ? `+${item.marksDelta}` : item.marksDelta} marks
                      </span>
                    )}
                    <span className="text-slate-400">
                      Page {item.pageNumber} — {item.sectionTitle}
                    </span>
                  </div>
                </div>

                <p className="mb-2 font-semibold text-slate-100">{item.question}</p>
                <div className="mb-2 flex flex-wrap gap-3 text-[11px]">
                  <span
                    className={
                      item.isCorrect
                        ? "text-emerald-300"
                        : item.isSkipped
                          ? "text-slate-400"
                          : "text-rose-300"
                    }
                  >
                    Your Answer: <strong>{item.selectedOption ?? "Skipped"}</strong>
                  </span>
                  {!item.isCorrect && (
                    <span className="text-emerald-300">
                      Correct Answer: <strong>{item.correctOption}</strong>
                    </span>
                  )}
                </div>
                <p className="rounded-lg border border-indigo-500/20 bg-indigo-950/25 p-2.5 leading-relaxed text-slate-300">
                  <strong className="text-indigo-300">Explanation: </strong>
                  {item.explanation}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Standard Practice Quiz View (All Questions Listed) */}
      {mode === "quiz" && !submitted && deliveredQuestions.length > 0 && (
        <div className="space-y-4">
          {deliveredQuestions.map((q, idx) => {
            const chosen = answers[q.id];
            const showResult = typeof chosen === "number";

            return (
              <div
                key={q.id}
                className="rounded-2xl border border-slate-800 bg-[#070b18]/90 p-5"
              >
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-indigo-300">
                      Question {idx + 1} • {q.conceptTitle}
                    </span>
                    {q.difficulty && (
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${DIFF_BADGE[q.difficulty]}`}
                      >
                        {q.difficulty}
                      </span>
                    )}
                  </div>
                  <span className="rounded-full border border-slate-700 bg-slate-900 px-2.5 py-0.5 text-slate-400">
                    Page {q.pageNumber} — {q.sectionTitle}
                  </span>
                </div>
                <p className="mb-3 text-sm font-semibold leading-relaxed text-white">
                  {q.question}
                </p>

                <div className="grid gap-2 sm:grid-cols-2">
                  {q.options.map((opt, optIdx) => {
                    const isPicked = chosen === optIdx;
                    const isCorrect = q.correctIndex === optIdx;
                    let optionClass =
                      "border-slate-800 bg-slate-900/70 text-slate-200 hover:border-indigo-500/40";

                    if (showResult) {
                      if (isCorrect) {
                        optionClass =
                          "border-emerald-500/60 bg-emerald-500/15 text-emerald-100";
                      } else if (isPicked && !isCorrect) {
                        optionClass =
                          "border-rose-500/60 bg-rose-500/15 text-rose-100";
                      }
                    }

                    return (
                      <button
                        key={optIdx}
                        type="button"
                        onClick={() => pickPracticeOption(q.id, optIdx)}
                        className={`flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-left text-xs transition ${optionClass}`}
                      >
                        <span className="mt-0.5 font-bold text-indigo-300">
                          {String.fromCharCode(65 + optIdx)}.
                        </span>
                        <span className="flex-1">{opt}</span>
                        {showResult && isCorrect && (
                          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                        )}
                        {showResult && isPicked && !isCorrect && (
                          <XCircle className="h-4 w-4 shrink-0 text-rose-400" />
                        )}
                      </button>
                    );
                  })}
                </div>

                {showResult && (
                  <div className="mt-3 rounded-xl border border-indigo-500/20 bg-indigo-950/30 p-3 text-xs leading-relaxed text-slate-300">
                    <strong className="text-indigo-300">Explanation: </strong>
                    {q.explanation}
                  </div>
                )}
              </div>
            );
          })}

          <div className="flex justify-end pt-2">
            <button
              type="button"
              onClick={() => void handleFinishEarly()}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-5 py-2.5 text-xs font-semibold text-white shadow-md shadow-indigo-600/25 transition hover:from-indigo-500 hover:to-violet-500"
            >
              <CheckCircle2 className="h-4 w-4" />
              Submit Quiz &amp; Sync Knowledge Gaps
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
