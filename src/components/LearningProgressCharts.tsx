"use client";

import React from "react";
import { BarChart3, PieChart } from "lucide-react";
import type { ConceptNode, DocumentOverview, GapStatus } from "@/lib/types";

interface LearningProgressChartsProps {
  overview: DocumentOverview;
  selectedConceptId: string | null;
  onSelectConcept: (conceptId: string) => void;
}

const BAR_COLORS: Record<GapStatus, { bar: string; badge: string; label: string }> = {
  mastered: {
    bar: "from-emerald-400 to-teal-500",
    badge: "text-emerald-300",
    label: "Mastered",
  },
  omission: {
    bar: "from-amber-400 to-orange-500",
    badge: "text-amber-300",
    label: "Omission",
  },
  misconception: {
    bar: "from-rose-500 to-pink-600",
    badge: "text-rose-300",
    label: "Misconception",
  },
  surface: {
    bar: "from-violet-400 to-purple-600",
    badge: "text-violet-300",
    label: "Surface",
  },
  untested: {
    bar: "from-slate-600 to-slate-500",
    badge: "text-slate-400",
    label: "Untested",
  },
};

const DONUT_SEGMENTS: {
  key: keyof Pick<
    DocumentOverview["stats"],
    "mastered" | "omission" | "misconception" | "surface" | "untested"
  >;
  label: string;
  color: string;
  dotClass: string;
}[] = [
  { key: "mastered", label: "Mastered", color: "#34d399", dotClass: "bg-emerald-400" },
  { key: "omission", label: "Omissions", color: "#fbbf24", dotClass: "bg-amber-400" },
  { key: "misconception", label: "Misconceptions", color: "#fb7185", dotClass: "bg-rose-400" },
  { key: "surface", label: "Surface Recall", color: "#a78bfa", dotClass: "bg-violet-400" },
  { key: "untested", label: "Untested", color: "#475569", dotClass: "bg-slate-500" },
];

export function LearningProgressCharts({
  overview,
  selectedConceptId,
  onSelectConcept,
}: LearningProgressChartsProps) {
  const { concepts, stats } = overview;
  const total = Math.max(stats.totalConcepts, 1);
  const radius = 52;
  const circumference = 2 * Math.PI * radius;

  // Build SVG donut dash segments
  const donutSegments = DONUT_SEGMENTS.reduce<
    { key: string; color: string; dash: number; offset: number }[]
  >((acc, seg) => {
    const count = stats[seg.key];
    if (count <= 0) return acc;
    const prevUsed = acc.reduce((s, item) => s + item.dash, 0);
    const dash = (count / total) * circumference;
    acc.push({
      key: seg.key,
      color: seg.color,
      dash,
      offset: -prevUsed,
    });
    return acc;
  }, []);

  return (
    <div className="grid gap-5 xl:grid-cols-12">
      {/* Left: Concept Mastery Progress Chart */}
      <div className="rounded-2xl border border-indigo-500/20 bg-[#0b1224]/90 p-5 shadow-lg shadow-indigo-950/20 backdrop-blur transition hover:border-indigo-400/35 xl:col-span-7">
        <div className="mb-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-400 ring-1 ring-indigo-500/30">
              <BarChart3 className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-white">
                Concept Mastery Progress
              </h3>
              <p className="text-[11px] text-slate-400">
                Click any bar to jump directly to its Feynman diagnostic
              </p>
            </div>
          </div>
          <span className="rounded-full border border-indigo-500/25 bg-indigo-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-300">
            {concepts.length} Concepts
          </span>
        </div>

        <div className="space-y-3">
          {concepts.map((concept: ConceptNode) => {
            const style = BAR_COLORS[concept.status];
            const isSelected = concept.id === selectedConceptId;
            const widthPct = concept.attemptsCount > 0 ? Math.max(8, concept.masteryScore) : 4;

            return (
              <button
                key={concept.id}
                type="button"
                onClick={() => onSelectConcept(concept.id)}
                className={`group w-full rounded-xl border p-2.5 text-left transition ${
                  isSelected
                    ? "border-indigo-400/60 bg-indigo-500/10"
                    : "border-slate-800/80 bg-slate-900/40 hover:border-indigo-500/35 hover:bg-slate-900/80"
                }`}
              >
                <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
                  <span className="truncate font-medium text-slate-200 group-hover:text-white">
                    {concept.title}
                  </span>
                  <div className="flex shrink-0 items-center gap-2 text-[11px]">
                    <span className={`font-medium ${style.badge}`}>{style.label}</span>
                    <span className="font-bold text-white tabular-nums">
                      {concept.attemptsCount > 0 ? `${concept.masteryScore}%` : "—"}
                    </span>
                  </div>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800/90">
                  <div
                    className={`h-full rounded-full bg-gradient-to-r ${style.bar} transition-all duration-500`}
                    style={{ width: `${widthPct}%` }}
                  />
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Right: Gap Distribution Donut Chart */}
      <div className="flex flex-col justify-between rounded-2xl border border-indigo-500/20 bg-[#0b1224]/90 p-5 shadow-lg shadow-indigo-950/20 backdrop-blur transition hover:border-indigo-400/35 xl:col-span-5">
        <div className="mb-4 flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-violet-500/15 text-violet-400 ring-1 ring-violet-500/30">
            <PieChart className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-white">
              Diagnostic Gap Distribution
            </h3>
            <p className="text-[11px] text-slate-400">
              Real-time classification breakdown across your deck
            </p>
          </div>
        </div>

        <div className="my-2 flex flex-col items-center justify-center gap-5 sm:flex-row xl:flex-col">
          <div className="relative flex h-40 w-40 items-center justify-center">
            <svg viewBox="0 0 140 140" className="h-full w-full -rotate-90">
              <circle
                cx="70"
                cy="70"
                r={radius}
                fill="none"
                stroke="#1e293b"
                strokeWidth="15"
              />
              {donutSegments.map((seg) => (
                <circle
                  key={seg.key}
                  cx="70"
                  cy="70"
                  r={radius}
                  fill="none"
                  stroke={seg.color}
                  strokeWidth="15"
                  strokeDasharray={`${seg.dash} ${circumference}`}
                  strokeDashoffset={seg.offset}
                  className="transition-all duration-500"
                />
              ))}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Readiness
              </span>
              <span className="text-2xl font-extrabold text-white">
                {stats.averageMastery}%
              </span>
            </div>
          </div>

          <div className="grid w-full grid-cols-2 gap-2 text-xs">
            {DONUT_SEGMENTS.map((seg) => (
              <div
                key={seg.key}
                className="flex items-center justify-between rounded-lg border border-slate-800/80 bg-slate-900/50 px-2.5 py-1.5"
              >
                <span className="flex items-center gap-1.5 text-slate-300">
                  <span className={`h-2 w-2 rounded-full ${seg.dotClass}`} />
                  {seg.label}
                </span>
                <span className="font-bold text-white tabular-nums">{stats[seg.key]}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
