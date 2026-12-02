"use client";

import React, { useMemo, useState } from "react";
import {
  ArrowRight,
  Bell,
  BellRing,
  CalendarDays,
  CheckCircle2,
  Clock,
  Loader2,
  RotateCcw,
  Sparkles,
  ThumbsUp,
} from "lucide-react";
import { SRS_INTERVAL_DAYS } from "@/lib/chunking";
import type { ConceptNode, DocumentOverview, GapStatus, StudyPlanDay } from "@/lib/types";

interface PlannerRemindersPanelProps {
  documentId: string;
  documentTitle: string;
  concepts: ConceptNode[];
  onReviseConcept: (conceptId: string) => void;
  onOverviewUpdated?: (overview: DocumentOverview) => void;
}

const REMINDER_PRIORITY: Record<
  GapStatus,
  { rank: number; urgency: string; classes: string; actionLabel: string }
> = {
  misconception: {
    rank: 0,
    urgency: "Urgent — 1-Day Reset",
    classes: "border-rose-500/35 bg-rose-500/10 text-rose-300",
    actionLabel: "Fix Now",
  },
  omission: {
    rank: 1,
    urgency: "Due Today — Blind Spot",
    classes: "border-amber-500/35 bg-amber-500/10 text-amber-300",
    actionLabel: "Revise",
  },
  surface: {
    rank: 2,
    urgency: "Due Soon — Surface Recall",
    classes: "border-violet-500/35 bg-violet-500/10 text-violet-300",
    actionLabel: "Deepen",
  },
  untested: {
    rank: 3,
    urgency: "Unscheduled — Test First",
    classes: "border-indigo-500/35 bg-indigo-500/10 text-indigo-300",
    actionLabel: "Test",
  },
  mastered: {
    rank: 4,
    urgency: "Scheduled Spaced Review",
    classes: "border-emerald-500/35 bg-emerald-500/10 text-emerald-300",
    actionLabel: "Review",
  },
};

function formatReviewDate(iso?: string): string {
  if (!iso) return "Due now (1-day)";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Due now";
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export function PlannerRemindersPanel({
  documentId,
  documentTitle,
  concepts,
  onReviseConcept,
  onOverviewUpdated,
}: PlannerRemindersPanelProps) {
  const [strategy, setStrategy] = useState<string | null>(null);
  const [days, setDays] = useState<StudyPlanDay[]>([]);
  const [loading, setLoading] = useState(false);
  const [srsBusyId, setSrsBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reminderStatus, setReminderStatus] = useState<string | null>(null);

  const revisionQueue = useMemo(() => {
    return [...concepts].sort((a, b) => {
      // Forgotten items first, then gap priority, then lowest mastery
      const aForg = a.srsState === "forgotten" ? 0 : 1;
      const bForg = b.srsState === "forgotten" ? 0 : 1;
      if (aForg !== bForg) return aForg - bForg;
      const diff = REMINDER_PRIORITY[a.status].rank - REMINDER_PRIORITY[b.status].rank;
      return diff !== 0 ? diff : a.masteryScore - b.masteryScore;
    });
  }, [concepts]);

  const srsSummary = useMemo(() => {
    let remembered = 0;
    let forgotten = 0;
    let dueCount = 0;
    const nowTs = new Date().getTime();

    for (const c of concepts) {
      remembered += c.rememberedCount ?? (c.srsState === "remembered" ? 1 : 0);
      forgotten += c.forgottenCount ?? (c.srsState === "forgotten" ? 1 : 0);
      const isWeak =
        c.srsState === "forgotten" ||
        c.status === "misconception" ||
        c.status === "omission" ||
        c.status === "surface";
      const isDue = c.nextReviewAt ? new Date(c.nextReviewAt).getTime() <= nowTs : isWeak;
      if (isWeak || isDue) dueCount++;
    }

    return { remembered, forgotten, dueCount };
  }, [concepts]);

  async function generateStudyPlan() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/study-kit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ documentId, mode: "planner" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to generate study plan.");
      setStrategy(data.planner?.summaryStrategy ?? null);
      setDays(data.planner?.days ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to generate study plan.");
    } finally {
      setLoading(false);
    }
  }

  async function markSrsOutcome(conceptId: string, outcome: "remembered" | "forgotten") {
    setSrsBusyId(conceptId);
    try {
      const res = await fetch("/api/srs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ conceptId, outcome }),
      });
      const data = await res.json();
      if (res.ok && data.overview) {
        onOverviewUpdated?.(data.overview as DocumentOverview);
        const updatedConcept = data.concept as ConceptNode;
        setReminderStatus(
          outcome === "remembered"
            ? `Marked "${updatedConcept.title}" as Remembered — next review scheduled in ${updatedConcept.srsIntervalDays ?? 1} day(s).`
            : `Marked "${updatedConcept.title}" as Forgotten — reset to 1-day urgent revision interval.`
        );
      }
    } finally {
      setSrsBusyId(null);
    }
  }

  async function scheduleRevisionReminder() {
    const topWeak = revisionQueue[0];
    if (!topWeak) return;

    if (typeof window !== "undefined" && "Notification" in window) {
      const permission =
        Notification.permission === "granted"
          ? "granted"
          : await Notification.requestPermission();
      if (permission === "granted") {
        new Notification("GapFinder AI — Spaced Repetition Reminder", {
          body: `Revise "${topWeak.title}" (${topWeak.srsIntervalDays ?? 1}-day interval • ${REMINDER_PRIORITY[topWeak.status].urgency}).`,
        });
        setReminderStatus(`Browser notification sent for "${topWeak.title}".`);
        return;
      }
    }
    setReminderStatus(
      `Reminder queued: "${topWeak.title}" scheduled on ${topWeak.srsIntervalDays ?? 1}-day interval.`
    );
  }

  return (
    <div className="grid gap-5 xl:grid-cols-12">
      {/* Left: Smart Study Planner */}
      <div className="rounded-2xl border border-indigo-500/25 bg-[#0b1224]/95 p-6 shadow-xl shadow-indigo-950/30 backdrop-blur xl:col-span-6">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-cyan-600 text-white shadow-md shadow-indigo-600/25">
              <CalendarDays className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">Smart Study Planner</h2>
              <p className="text-xs text-slate-400">
                Personalized daily timetable built from your current gap scores
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={() => void generateStudyPlan()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-2 text-xs font-semibold text-white shadow-md shadow-indigo-600/25 transition hover:from-indigo-500 hover:to-violet-500 disabled:opacity-50"
          >
            {loading ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Scheduling...
              </>
            ) : (
              <>
                <Sparkles className="h-3.5 w-3.5" />
                {days.length > 0 ? "Refresh Timetable" : "Generate Daily Plan"}
              </>
            )}
          </button>
        </div>

        {error && (
          <div className="mb-4 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
            {error}
          </div>
        )}

        {days.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-700/80 bg-[#070b18]/70 p-7 text-center">
            <p className="text-sm font-semibold text-white">
              Build an Adaptive 5-Day Plan for &ldquo;{documentTitle}&rdquo;
            </p>
            <p className="mx-auto mt-1 max-w-md text-xs text-slate-400">
              Your timetable automatically front-loads misconceptions and omissions while scheduling mastered topics for light spaced review.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {strategy && (
              <div className="rounded-xl border border-indigo-500/25 bg-indigo-950/35 p-3.5 text-xs leading-relaxed text-indigo-100">
                <strong className="text-indigo-300">Study Strategy: </strong>
                {strategy}
              </div>
            )}
            {days.map((day, idx) => (
              <div
                key={idx}
                className="rounded-xl border border-slate-800 bg-[#070b18]/90 p-4 transition hover:border-indigo-500/35"
              >
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="rounded-lg bg-indigo-500/20 px-2.5 py-0.5 text-[11px] font-bold text-indigo-300">
                      {day.day}
                    </span>
                    <span className="text-xs font-bold text-white">{day.focusConcept}</span>
                  </div>
                  <div className="flex items-center gap-2 text-[11px]">
                    <span className="inline-flex items-center gap-1 text-slate-400">
                      <Clock className="h-3 w-3" />
                      {day.durationMinutes} min
                    </span>
                    <span
                      className={`rounded-full border px-2 py-0.5 font-semibold uppercase ${
                        day.priority === "high"
                          ? "border-rose-500/35 bg-rose-500/10 text-rose-300"
                          : day.priority === "medium"
                            ? "border-amber-500/35 bg-amber-500/10 text-amber-300"
                            : "border-emerald-500/35 bg-emerald-500/10 text-emerald-300"
                      }`}
                    >
                      {day.priority}
                    </span>
                  </div>
                </div>
                <p className="mb-2 text-[11px] font-medium text-violet-300">
                  Recommended Mode: {day.recommendedMode}
                </p>
                <ul className="list-disc space-y-1 pl-4 text-xs text-slate-300">
                  {day.tasks.map((t, i) => (
                    <li key={i}>{t}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Right: Spaced Repetition System (1d, 3d, 7d, 14d) */}
      <div className="rounded-2xl border border-indigo-500/25 bg-[#0b1224]/95 p-6 shadow-xl shadow-indigo-950/30 backdrop-blur xl:col-span-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-amber-500 to-rose-600 text-white shadow-md shadow-rose-600/25">
              <BellRing className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">
                Spaced Repetition System
              </h2>
              <p className="text-xs text-slate-400">
                1-day, 3-day, 7-day &amp; 14-day revision intervals • Tracks remembered vs. forgotten
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void scheduleRevisionReminder()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-200 transition hover:bg-amber-500/20"
          >
            <Bell className="h-3.5 w-3.5" />
            Remind Me
          </button>
        </div>

        {/* SRS Counters */}
        <div className="mb-4 grid grid-cols-3 gap-2.5 text-center text-xs">
          <div className="rounded-xl border border-amber-500/25 bg-amber-500/10 p-2.5">
            <div className="text-lg font-extrabold text-amber-300 tabular-nums">
              {srsSummary.dueCount}
            </div>
            <div className="text-[10px] font-medium text-amber-200/80">Scheduled / Weak</div>
          </div>
          <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-2.5">
            <div className="text-lg font-extrabold text-emerald-300 tabular-nums">
              {srsSummary.remembered}
            </div>
            <div className="text-[10px] font-medium text-emerald-200/80">Remembered</div>
          </div>
          <div className="rounded-xl border border-rose-500/25 bg-rose-500/10 p-2.5">
            <div className="text-lg font-extrabold text-rose-300 tabular-nums">
              {srsSummary.forgotten}
            </div>
            <div className="text-[10px] font-medium text-rose-200/80">Forgotten</div>
          </div>
        </div>

        {reminderStatus && (
          <div className="mb-4 flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-200">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
            {reminderStatus}
          </div>
        )}

        <div className="space-y-3">
          {revisionQueue.map((concept) => {
            const meta = REMINDER_PRIORITY[concept.status];
            const activeInterval = concept.srsIntervalDays ?? 1;
            const busy = srsBusyId === concept.id;

            return (
              <div
                key={concept.id}
                className="space-y-2.5 rounded-xl border border-slate-800 bg-[#070b18]/90 p-3.5"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-xs font-bold text-white">
                        {concept.title}
                      </span>
                      {concept.srsState && concept.srsState !== "new" && (
                        <span
                          className={`rounded px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                            concept.srsState === "remembered"
                              ? "bg-emerald-500/20 text-emerald-300"
                              : "bg-rose-500/20 text-rose-300"
                          }`}
                        >
                          {concept.srsState}
                        </span>
                      )}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${meta.classes}`}
                      >
                        {meta.urgency}
                      </span>
                      <span className="text-[10px] text-slate-400">
                        Next: <strong className="text-slate-200">{formatReviewDate(concept.nextReviewAt)}</strong>
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onReviseConcept(concept.id)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-indigo-600/25 px-2.5 py-1.5 text-[11px] font-semibold text-indigo-200 ring-1 ring-indigo-500/40 transition hover:bg-indigo-600/40"
                  >
                    {meta.actionLabel}
                    <ArrowRight className="h-3 w-3" />
                  </button>
                </div>

                {/* 1d / 3d / 7d / 14d Interval Bar + Remembered / Forgotten Controls */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-2">
                  <div className="flex items-center gap-1">
                    {SRS_INTERVAL_DAYS.map((day) => (
                      <span
                        key={day}
                        className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                          activeInterval === day
                            ? "bg-indigo-600 text-white"
                            : "bg-slate-800/80 text-slate-500"
                        }`}
                      >
                        {day}d
                      </span>
                    ))}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void markSrsOutcome(concept.id, "remembered")}
                      className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-2 py-1 text-[10px] font-semibold text-emerald-300 transition hover:bg-emerald-500/20 disabled:opacity-40"
                    >
                      <ThumbsUp className="h-3 w-3" />
                      Remembered
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void markSrsOutcome(concept.id, "forgotten")}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-500/35 bg-rose-500/10 px-2 py-1 text-[10px] font-semibold text-rose-300 transition hover:bg-rose-500/20 disabled:opacity-40"
                    >
                      <RotateCcw className="h-3 w-3" />
                      Forgotten (1d)
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
