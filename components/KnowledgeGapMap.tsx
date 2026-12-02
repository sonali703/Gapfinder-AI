"use client";

import React, { useMemo, useState } from "react";
import { GitBranch, Network } from "lucide-react";
import type { ConceptNode, GapStatus } from "@/lib/types";

interface KnowledgeGapMapProps {
  documentTitle: string;
  concepts: ConceptNode[];
  selectedConceptId: string | null;
  onSelectConcept: (conceptId: string) => void;
}

const STATUS_STYLE: Record<
  GapStatus,
  {
    fill: string;
    stroke: string;
    text: string;
    subtext: string;
    label: string;
    badgeClasses: string;
    dotColor: string;
  }
> = {
  mastered: {
    fill: "#0b2421",
    stroke: "#34d399",
    text: "#ecfdf5",
    subtext: "#6ee7b7",
    label: "Mastered",
    badgeClasses: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
    dotColor: "#34d399",
  },
  omission: {
    fill: "#261c0b",
    stroke: "#fbbf24",
    text: "#fffbeb",
    subtext: "#fcd34d",
    label: "Omission",
    badgeClasses: "border-amber-500/30 bg-amber-500/10 text-amber-300",
    dotColor: "#fbbf24",
  },
  misconception: {
    fill: "#280d18",
    stroke: "#fb7185",
    text: "#fff1f2",
    subtext: "#fda4af",
    label: "Misconception",
    badgeClasses: "border-rose-500/30 bg-rose-500/10 text-rose-300",
    dotColor: "#fb7185",
  },
  surface: {
    fill: "#1d1333",
    stroke: "#a78bfa",
    text: "#f5f3ff",
    subtext: "#c4b5fd",
    label: "Surface Recall",
    badgeClasses: "border-violet-500/30 bg-violet-500/10 text-violet-300",
    dotColor: "#a78bfa",
  },
  untested: {
    fill: "#111a31",
    stroke: "#475569",
    text: "#e2e8f0",
    subtext: "#94a3b8",
    label: "Untested",
    badgeClasses: "border-slate-700 bg-slate-800/70 text-slate-300",
    dotColor: "#64748b",
  },
};

function wrapTitle(text: string, maxCharsPerLine = 20): [string, string | null] {
  if (text.length <= maxCharsPerLine) return [text, null];
  const words = text.split(" ");
  let line1 = "";
  let line2 = "";
  for (const w of words) {
    if ((line1 + " " + w).trim().length <= maxCharsPerLine && !line2) {
      line1 = (line1 + " " + w).trim();
    } else {
      line2 = (line2 + " " + w).trim();
    }
  }
  if (!line1) {
    return [text.slice(0, maxCharsPerLine - 1) + "…", null];
  }
  if (line2.length > maxCharsPerLine) {
    line2 = line2.slice(0, maxCharsPerLine - 1).trim() + "…";
  }
  return [line1, line2 || null];
}

export function KnowledgeGapMap({
  documentTitle,
  concepts,
  selectedConceptId,
  onSelectConcept,
}: KnowledgeGapMapProps) {
  const [viewMode, setViewMode] = useState<"radial" | "dependency">("radial");

  const width = 780;
  const height = 400;
  const cx = width / 2;
  const cy = height / 2;
  const radiusX = 258;
  const radiusY = 136;

  const avgMastery =
    concepts.length > 0
      ? Math.round(concepts.reduce((sum, c) => sum + c.masteryScore, 0) / concepts.length)
      : 0;

  const hubRadius = 56;
  const circumference = 2 * Math.PI * (hubRadius + 6);
  const progressDash = (avgMastery / 100) * circumference;

  const shortDoc =
    documentTitle.length > 18 ? `${documentTitle.slice(0, 17).trim()}…` : documentTitle;

  // Compute Knowledge Dependency Graph layout & edges
  const dependencyLayout = useMemo(() => {
    const tiers: Record<ConceptNode["difficulty"], ConceptNode[]> = {
      foundational: [],
      intermediate: [],
      advanced: [],
    };
    concepts.forEach((c) => {
      tiers[c.difficulty].push(c);
    });

    // If all landed in one tier, distribute gracefully across columns
    const activeTiers = (["foundational", "intermediate", "advanced"] as const).filter(
      (t) => tiers[t].length > 0
    );

    const colXMap: Record<ConceptNode["difficulty"], number> = {
      foundational: activeTiers.length === 1 ? 390 : 128,
      intermediate: activeTiers.length === 2 && tiers.advanced.length === 0 ? 590 : 390,
      advanced: 652,
    };

    const positions = new Map<string, { x: number; y: number; concept: ConceptNode }>();
    for (const tier of ["foundational", "intermediate", "advanced"] as const) {
      const list = tiers[tier];
      const count = list.length;
      if (count === 0) continue;
      const topPad = 78;
      const usableH = height - 115;
      list.forEach((concept, idx) => {
        const y =
          count === 1
            ? height / 2 + 12
            : topPad + (idx / Math.max(count - 1, 1)) * usableH;
        positions.set(concept.id, { x: colXMap[tier], y, concept });
      });
    }

    // Build prerequisite edges (explicit from AI or inferred tier progression)
    const edges: { from: ConceptNode; to: ConceptNode; blocked: boolean }[] = [];
    const byLowerTitle = new Map<string, ConceptNode>();
    concepts.forEach((c) => byLowerTitle.set(c.title.toLowerCase(), c));

    for (const c of concepts) {
      const explicit = (c.prerequisites ?? [])
        .map((title) => {
          const exact = byLowerTitle.get(title.toLowerCase());
          if (exact) return exact;
          return concepts.find((other) =>
            other.title.toLowerCase().includes(title.toLowerCase())
          );
        })
        .filter((x): x is ConceptNode => Boolean(x && x.id !== c.id));

      if (explicit.length > 0) {
        for (const pre of explicit) {
          edges.push({
            from: pre,
            to: c,
            blocked: pre.status === "misconception" || pre.status === "omission",
          });
        }
      } else if (c.difficulty === "intermediate" && tiers.foundational.length > 0) {
        const pre = tiers.foundational[0];
        edges.push({
          from: pre,
          to: c,
          blocked: pre.status === "misconception" || pre.status === "omission",
        });
      } else if (c.difficulty === "advanced") {
        const pool = tiers.intermediate.length > 0 ? tiers.intermediate : tiers.foundational;
        if (pool.length > 0) {
          const pre = pool[0];
          edges.push({
            from: pre,
            to: c,
            blocked: pre.status === "misconception" || pre.status === "omission",
          });
        }
      }
    }

    return { positions, edges };
  }, [concepts]);

  return (
    <div className="rounded-2xl border border-indigo-500/20 bg-[#0b1224]/90 p-5 shadow-lg shadow-indigo-950/25 backdrop-blur transition hover:border-indigo-400/35">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500/25 to-violet-500/25 text-indigo-300 ring-1 ring-indigo-500/35">
            {viewMode === "radial" ? (
              <Network className="h-4 w-4" />
            ) : (
              <GitBranch className="h-4 w-4" />
            )}
          </div>
          <div>
            <h3 className="text-sm font-semibold text-white">
              {viewMode === "radial"
                ? "Interactive Knowledge Gap Map"
                : "Knowledge Dependency Graph"}
            </h3>
            <p className="text-[11px] text-slate-400">
              {viewMode === "radial"
                ? "Click any concept node to run a RAG-grounded Feynman diagnosis"
                : "Prerequisite links show how foundational concepts unlock advanced topics"}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-slate-800 bg-[#070b18] p-1 text-[11px] font-semibold">
            <button
              type="button"
              onClick={() => setViewMode("radial")}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 transition ${
                viewMode === "radial"
                  ? "bg-indigo-600 text-white"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <Network className="h-3 w-3" />
              Gap Map
            </button>
            <button
              type="button"
              onClick={() => setViewMode("dependency")}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 transition ${
                viewMode === "dependency"
                  ? "bg-violet-600 text-white"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <GitBranch className="h-3 w-3" />
              Dependency Graph
            </button>
          </div>
        </div>
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-1.5 text-[11px]">
        {(Object.keys(STATUS_STYLE) as GapStatus[]).map((key) => (
          <span
            key={key}
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-medium ${STATUS_STYLE[key].badgeClasses}`}
          >
            <span
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: STATUS_STYLE[key].dotColor }}
            />
            {STATUS_STYLE[key].label}
          </span>
        ))}
      </div>

      <div className="overflow-x-auto rounded-xl border border-indigo-500/15 bg-[#070b18] p-2">
        {viewMode === "radial" ? (
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="h-auto w-full min-w-[560px] select-none"
            role="img"
            aria-label={`Knowledge gap graph for ${documentTitle}`}
          >
            <defs>
              <radialGradient id="canvasGlow" cx="50%" cy="50%" r="55%">
                <stop offset="0%" stopColor="#4f46e5" stopOpacity="0.18" />
                <stop offset="100%" stopColor="#070b18" stopOpacity="0" />
              </radialGradient>
              <radialGradient id="hubGrad" cx="35%" cy="30%" r="70%">
                <stop offset="0%" stopColor="#818cf8" />
                <stop offset="55%" stopColor="#4f46e5" />
                <stop offset="100%" stopColor="#312e81" />
              </radialGradient>
              <filter id="glowShadow" x="-15%" y="-15%" width="130%" height="135%">
                <feDropShadow dx="0" dy="4" stdDeviation="6" floodColor="#000000" floodOpacity="0.45" />
              </filter>
            </defs>

            <rect x="0" y="0" width={width} height={height} fill="url(#canvasGlow)" />

            <ellipse
              cx={cx}
              cy={cy}
              rx={radiusX}
              ry={radiusY}
              fill="none"
              stroke="#1e293b"
              strokeDasharray="5 6"
              strokeWidth="1.5"
            />

            {concepts.map((concept, idx) => {
              const angle = (idx / Math.max(concepts.length, 1)) * Math.PI * 2 - Math.PI / 2;
              const nx = cx + Math.cos(angle) * radiusX;
              const ny = cy + Math.sin(angle) * radiusY;
              const style = STATUS_STYLE[concept.status];
              const isSelected = concept.id === selectedConceptId;

              return (
                <line
                  key={`edge-${concept.id}`}
                  x1={cx}
                  y1={cy}
                  x2={nx}
                  y2={ny}
                  stroke={isSelected ? "#818cf8" : style.stroke}
                  strokeWidth={isSelected ? 2.8 : 1.6}
                  strokeDasharray={concept.status === "untested" ? "5 4" : undefined}
                  strokeOpacity={isSelected ? 0.95 : 0.45}
                />
              );
            })}

            <g filter="url(#glowShadow)">
              <circle
                cx={cx}
                cy={cy}
                r={hubRadius + 6}
                fill="none"
                stroke="#1e293b"
                strokeWidth="5"
              />
              <circle
                cx={cx}
                cy={cy}
                r={hubRadius + 6}
                fill="none"
                stroke="#818cf8"
                strokeWidth="5"
                strokeLinecap="round"
                strokeDasharray={`${progressDash} ${circumference}`}
                transform={`rotate(-90 ${cx} ${cy})`}
              />
              <circle cx={cx} cy={cy} r={hubRadius} fill="url(#hubGrad)" />
              <text
                x={cx}
                y={cy - 12}
                textAnchor="middle"
                fill="#e0e7ff"
                fontSize="9.5"
                fontWeight="700"
                letterSpacing="0.8"
              >
                READINESS
              </text>
              <text
                x={cx}
                y={cy + 13}
                textAnchor="middle"
                fill="#ffffff"
                fontSize="22"
                fontWeight="800"
              >
                {avgMastery}%
              </text>
              <text
                x={cx}
                y={cy + 29}
                textAnchor="middle"
                fill="#c7d2fe"
                fontSize="9.5"
                fontWeight="500"
              >
                {shortDoc}
              </text>
            </g>

            {concepts.map((concept, idx) => {
              const angle = (idx / Math.max(concepts.length, 1)) * Math.PI * 2 - Math.PI / 2;
              const nx = cx + Math.cos(angle) * radiusX;
              const ny = cy + Math.sin(angle) * radiusY;
              const style = STATUS_STYLE[concept.status];
              const isSelected = concept.id === selectedConceptId;
              const boxW = 180;
              const boxH = 62;
              const [line1, line2] = wrapTitle(concept.title, 21);

              return (
                <g
                  key={concept.id}
                  transform={`translate(${nx - boxW / 2}, ${ny - boxH / 2})`}
                  onClick={() => onSelectConcept(concept.id)}
                  className="cursor-pointer transition-opacity hover:opacity-95"
                  filter="url(#glowShadow)"
                >
                  {isSelected && (
                    <rect
                      x={-4}
                      y={-4}
                      width={boxW + 8}
                      height={boxH + 8}
                      rx={15}
                      fill="none"
                      stroke="#818cf8"
                      strokeOpacity="0.45"
                      strokeWidth="3"
                    />
                  )}
                  <rect
                    width={boxW}
                    height={boxH}
                    rx={12}
                    fill={style.fill}
                    stroke={isSelected ? "#a5b4fc" : style.stroke}
                    strokeWidth={isSelected ? 2.4 : 1.5}
                  />
                  <circle cx={14} cy={17} r={4.5} fill={style.dotColor} />
                  <text x={25} y={20} fill={style.text} fontSize="11.5" fontWeight="700">
                    {line1}
                  </text>
                  {line2 ? (
                    <>
                      <text x={25} y={33} fill={style.text} fontSize="11" fontWeight="600">
                        {line2}
                      </text>
                      <text x={14} y={51} fill={style.subtext} fontSize="10" fontWeight="500">
                        {style.label}
                        {concept.attemptsCount > 0 ? ` • ${concept.masteryScore}%` : " • Click to test"}
                      </text>
                    </>
                  ) : (
                    <text x={14} y={45} fill={style.subtext} fontSize="10" fontWeight="500">
                      {style.label}
                      {concept.attemptsCount > 0 ? ` • ${concept.masteryScore}%` : " • Click to test"}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        ) : (
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="h-auto w-full min-w-[560px] select-none"
            role="img"
            aria-label={`Knowledge dependency graph for ${documentTitle}`}
          >
            <defs>
              <marker id="depArrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
                <path d="M0,0 L8,4 L0,8 Z" fill="#818cf8" />
              </marker>
              <marker id="depArrowWarn" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
                <path d="M0,0 L8,4 L0,8 Z" fill="#fb7185" />
              </marker>
            </defs>

            {/* Tier column headers */}
            <text x="128" y="26" textAnchor="middle" fill="#64748b" fontSize="10.5" fontWeight="700">
              FOUNDATIONAL
            </text>
            <text x="390" y="26" textAnchor="middle" fill="#64748b" fontSize="10.5" fontWeight="700">
              INTERMEDIATE
            </text>
            <text x="652" y="26" textAnchor="middle" fill="#64748b" fontSize="10.5" fontWeight="700">
              ADVANCED
            </text>

            {/* Prerequisite curved dependency paths */}
            {dependencyLayout.edges.map((edge, idx) => {
              const p1 = dependencyLayout.positions.get(edge.from.id);
              const p2 = dependencyLayout.positions.get(edge.to.id);
              if (!p1 || !p2) return null;
              const startX = p1.x + 86;
              const startY = p1.y;
              const endX = p2.x - 90;
              const endY = p2.y;
              const midX = (startX + endX) / 2;

              return (
                <path
                  key={`dep-${idx}`}
                  d={`M ${startX} ${startY} C ${midX} ${startY}, ${midX} ${endY}, ${endX} ${endY}`}
                  fill="none"
                  stroke={edge.blocked ? "#fb7185" : "#6366f1"}
                  strokeWidth={edge.blocked ? 2.2 : 1.8}
                  strokeDasharray={edge.blocked ? "5 4" : undefined}
                  strokeOpacity={0.75}
                  markerEnd={edge.blocked ? "url(#depArrowWarn)" : "url(#depArrow)"}
                />
              );
            })}

            {/* Tiered Concept Nodes */}
            {Array.from(dependencyLayout.positions.values()).map(({ x, y, concept }) => {
              const style = STATUS_STYLE[concept.status];
              const isSelected = concept.id === selectedConceptId;
              const boxW = 172;
              const boxH = 58;
              const [line1, line2] = wrapTitle(concept.title, 20);

              return (
                <g
                  key={`dep-node-${concept.id}`}
                  transform={`translate(${x - boxW / 2}, ${y - boxH / 2})`}
                  onClick={() => onSelectConcept(concept.id)}
                  className="cursor-pointer transition-opacity hover:opacity-95"
                >
                  {isSelected && (
                    <rect
                      x={-4}
                      y={-4}
                      width={boxW + 8}
                      height={boxH + 8}
                      rx={14}
                      fill="none"
                      stroke="#818cf8"
                      strokeOpacity="0.45"
                      strokeWidth="3"
                    />
                  )}
                  <rect
                    width={boxW}
                    height={boxH}
                    rx={12}
                    fill={style.fill}
                    stroke={isSelected ? "#a5b4fc" : style.stroke}
                    strokeWidth={isSelected ? 2.4 : 1.5}
                  />
                  <circle cx={14} cy={17} r={4} fill={style.dotColor} />
                  <text x={24} y={20} fill={style.text} fontSize="11" fontWeight="700">
                    {line1}
                  </text>
                  {line2 ? (
                    <>
                      <text x={24} y={32} fill={style.text} fontSize="10.5" fontWeight="600">
                        {line2}
                      </text>
                      <text x={14} y={49} fill={style.subtext} fontSize="9.5" fontWeight="500">
                        {style.label}
                        {concept.attemptsCount > 0 ? ` • ${concept.masteryScore}%` : ""}
                      </text>
                    </>
                  ) : (
                    <text x={14} y={43} fill={style.subtext} fontSize="9.5" fontWeight="500">
                      {style.label}
                      {concept.attemptsCount > 0 ? ` • ${concept.masteryScore}%` : ""}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        )}
      </div>
    </div>
  );
}
