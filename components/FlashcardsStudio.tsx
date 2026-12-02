"use client";

import React, { useState } from "react";
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Layers,
  Lightbulb,
  Loader2,
  RotateCcw,
  Shuffle,
  Sparkles,
} from "lucide-react";
import type { FlashcardItem } from "@/lib/types";

interface FlashcardsStudioProps {
  documentId: string;
  documentTitle: string;
}

export function FlashcardsStudio({ documentId, documentTitle }: FlashcardsStudioProps) {
  const [cards, setCards] = useState<FlashcardItem[]>([]);
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [masteredIds, setMasteredIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function generateFlashcards() {
    setLoading(true);
    setError(null);
    setIndex(0);
    setFlipped(false);
    setShowHint(false);
    setMasteredIds(new Set());

    try {
      const res = await fetch("/api/study-kit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ documentId, mode: "flashcards" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to generate flashcards.");
      setCards(data.flashcards ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to generate flashcards.");
    } finally {
      setLoading(false);
    }
  }

  function shuffleCards() {
    setCards((prev) => {
      const copy = [...prev];
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return copy;
    });
    setIndex(0);
    setFlipped(false);
    setShowHint(false);
  }

  const activeCard = cards[index] ?? null;

  return (
    <div className="animate-fade-up rounded-2xl border border-indigo-500/25 bg-[#0b1224]/95 p-6 shadow-xl shadow-indigo-950/30 backdrop-blur">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-indigo-600 text-white shadow-md shadow-violet-600/25">
            <Layers className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-white">AI Flashcards</h2>
            <p className="text-xs text-slate-400">
              Active-recall revision deck generated from &ldquo;{documentTitle}&rdquo;
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {cards.length > 0 && (
            <button
              type="button"
              onClick={shuffleCards}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-200 transition hover:bg-slate-800"
            >
              <Shuffle className="h-3.5 w-3.5 text-indigo-400" />
              Shuffle
            </button>
          )}
          <button
            type="button"
            disabled={loading}
            onClick={() => void generateFlashcards()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-2 text-xs font-semibold text-white shadow-md shadow-indigo-600/25 transition hover:from-indigo-500 hover:to-violet-500 disabled:opacity-50"
          >
            {loading ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Building Deck...
              </>
            ) : (
              <>
                <Sparkles className="h-3.5 w-3.5" />
                {cards.length > 0 ? "Regenerate Flashcards" : "Generate AI Flashcards"}
              </>
            )}
          </button>
        </div>
      </div>

      {error && (
        <div className="mb-4 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
          {error}
        </div>
      )}

      {!activeCard ? (
        <div className="rounded-2xl border border-dashed border-slate-700/80 bg-[#070b18]/70 p-8 text-center">
          <p className="text-sm font-semibold text-white">
            Create Instant Active-Recall Flashcards
          </p>
          <p className="mx-auto mt-1 max-w-md text-xs text-slate-400">
            Click <strong>Generate AI Flashcards</strong> to turn key mechanisms and weak topics from your PDF into quick-flip revision cards.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
            <span>
              Card {index + 1} of {cards.length} •{" "}
              <strong className="text-indigo-300">{activeCard.conceptTitle}</strong>
            </span>
            <span>
              Known: <strong className="text-emerald-300">{masteredIds.size}</strong> / {cards.length}
            </span>
          </div>

          {/* Flip Card Surface */}
          <button
            type="button"
            onClick={() => setFlipped((v) => !v)}
            className={`group flex min-h-[220px] w-full flex-col justify-between rounded-2xl border p-6 text-left transition-all ${
              flipped
                ? "border-emerald-500/40 bg-gradient-to-br from-emerald-950/35 to-[#070b18]"
                : "border-indigo-500/35 bg-gradient-to-br from-indigo-950/40 to-[#070b18] hover:border-indigo-400/60"
            }`}
          >
            <div className="flex w-full items-center justify-between text-[11px]">
              <span
                className={`rounded-full border px-2.5 py-0.5 font-semibold ${
                  flipped
                    ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-300"
                    : "border-indigo-500/35 bg-indigo-500/15 text-indigo-300"
                }`}
              >
                {flipped ? "ANSWER (GROUNDED)" : "PROMPT — CLICK TO FLIP"}
              </span>
              <span className="text-slate-400">
                Page {activeCard.pageNumber} — {activeCard.sectionTitle}
              </span>
            </div>

            <div className="my-5 text-base font-semibold leading-relaxed text-white sm:text-lg">
              {flipped ? activeCard.back : activeCard.front}
            </div>

            <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
              <RotateCcw className="h-3 w-3" />
              Click card to flip between prompt and answer
            </div>
          </button>

          {showHint && !flipped && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200">
              <strong>Hint:</strong> {activeCard.hint}
            </div>
          )}

          {/* Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={index === 0}
                onClick={() => {
                  setIndex((i) => Math.max(0, i - 1));
                  setFlipped(false);
                  setShowHint(false);
                }}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800 disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" />
                Prev
              </button>
              <button
                type="button"
                disabled={index === cards.length - 1}
                onClick={() => {
                  setIndex((i) => Math.min(cards.length - 1, i + 1));
                  setFlipped(false);
                  setShowHint(false);
                }}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800 disabled:opacity-40"
              >
                Next
                <ChevronRight className="h-4 w-4" />
              </button>
              {!flipped && (
                <button
                  type="button"
                  onClick={() => setShowHint((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-500/20"
                >
                  <Lightbulb className="h-3.5 w-3.5" />
                  {showHint ? "Hide Hint" : "Show Hint"}
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                setMasteredIds((prev) => {
                  const next = new Set(prev);
                  if (next.has(activeCard.id)) {
                    next.delete(activeCard.id);
                  } else {
                    next.add(activeCard.id);
                  }
                  return next;
                });
              }}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                masteredIds.has(activeCard.id)
                  ? "border border-emerald-500/50 bg-emerald-500/20 text-emerald-200"
                  : "border border-slate-700 bg-slate-900 text-slate-200 hover:border-emerald-500/40"
              }`}
            >
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
              {masteredIds.has(activeCard.id) ? "Marked as Known" : "Mark Known"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
