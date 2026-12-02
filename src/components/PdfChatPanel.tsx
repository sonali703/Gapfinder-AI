"use client";

import React, { useState } from "react";
import { BookMarked, Bot, Loader2, MessageSquareText, Send, User } from "lucide-react";
import type { PdfChatMessage } from "@/lib/types";

let pdfMsgSeq = 0;
function nextPdfMsgId(prefix: string): string {
  pdfMsgSeq += 1;
  return `${prefix}_${pdfMsgSeq}`;
}

interface PdfChatPanelProps {
  documentId: string;
  documentTitle: string;
}

export function PdfChatPanel({ documentId, documentTitle }: PdfChatPanelProps) {
  const [messages, setMessages] = useState<PdfChatMessage[]>([]);
  const [question, setQuestion] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function askPdf(text: string) {
    const trimmed = text.trim();
    if (!trimmed || loading) return;

    const userMsg: PdfChatMessage = {
      id: nextPdfMsgId("u"),
      role: "user",
      content: trimmed,
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setQuestion("");
    setLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/chat-pdf", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          documentId,
          question: trimmed,
          history: nextHistory.map((m) => ({ role: m.role, content: m.content })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to query document.");

      const assistantMsg: PdfChatMessage = {
        id: nextPdfMsgId("a"),
        role: "assistant",
        content: data.answer,
        citations: data.citations ?? [],
        confidence: data.confidence ?? data.telemetry?.confidence,
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to query PDF.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="animate-fade-up flex flex-col rounded-2xl border border-indigo-500/25 bg-[#0b1224]/95 shadow-xl shadow-indigo-950/30 backdrop-blur">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-6 py-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 text-white shadow-md shadow-blue-600/25">
            <MessageSquareText className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-white">Chat With PDF &amp; Notes</h2>
            <p className="text-xs text-slate-400">
              Ask any question about &ldquo;{documentTitle}&rdquo; with exact page &amp; section citations
            </p>
          </div>
        </div>
        <span className="rounded-full border border-indigo-500/30 bg-indigo-500/10 px-3 py-1 text-[11px] font-semibold text-indigo-300">
          Hybrid RAG • Cited Q&amp;A
        </span>
      </div>

      <div className="max-h-[420px] min-h-[220px] space-y-4 overflow-y-auto p-6">
        {messages.length === 0 && (
          <div className="space-y-3 rounded-xl border border-dashed border-slate-700/80 bg-[#070b18]/70 p-4 text-xs text-slate-300">
            <p className="text-slate-400">
              Ask a direct question about your uploaded material. Every answer includes retrieved source snippets and page citations:
            </p>
            <div className="flex flex-wrap gap-2">
              {[
                "Summarize the key mechanisms covered in this document",
                "What are the most important equations or conditions to memorize?",
                "Which common mistakes or misconceptions are warned about?",
              ].map((sampleQ) => (
                <button
                  key={sampleQ}
                  type="button"
                  disabled={loading}
                  onClick={() => void askPdf(sampleQ)}
                  className="rounded-full border border-indigo-500/25 bg-indigo-500/10 px-3 py-1 text-[11px] font-medium text-indigo-200 transition hover:border-indigo-400/50 hover:bg-indigo-500/20"
                >
                  {sampleQ}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((msg) => {
          const isUser = msg.role === "user";
          return (
            <div key={msg.id} className="space-y-2">
              <div className={`flex gap-2.5 ${isUser ? "justify-end" : "justify-start"}`}>
                {!isUser && (
                  <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-indigo-500/20 text-indigo-300 ring-1 ring-indigo-500/30">
                    <Bot className="h-3.5 w-3.5" />
                  </div>
                )}
                <div
                  className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-4 py-3 text-xs leading-relaxed ${
                    isUser
                      ? "bg-gradient-to-r from-indigo-600 to-violet-600 text-white"
                      : "border border-slate-800 bg-[#070b18]/90 text-slate-200"
                  }`}
                >
                  {msg.content}
                </div>
                {isUser && (
                  <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-800 text-slate-300 ring-1 ring-slate-700">
                    <User className="h-3.5 w-3.5" />
                  </div>
                )}
              </div>

              {!isUser && msg.confidence && (
                <div className="ml-9 flex flex-wrap items-center gap-2 text-[11px]">
                  <span
                    className={`rounded-full border px-2.5 py-0.5 font-semibold ${
                      msg.confidence.level === "high"
                        ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-300"
                        : msg.confidence.level === "medium"
                          ? "border-amber-500/35 bg-amber-500/10 text-amber-300"
                          : "border-rose-500/35 bg-rose-500/10 text-rose-300"
                    }`}
                  >
                    RAG Confidence: {msg.confidence.level.toUpperCase()} ({msg.confidence.score}%)
                  </span>
                  <span className="text-slate-400">{msg.confidence.reason}</span>
                </div>
              )}

              {!isUser && msg.citations && msg.citations.length > 0 && (
                <div className="ml-9 space-y-1.5">
                  <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-indigo-300">
                    <BookMarked className="h-3 w-3" />
                    Source Citations ({msg.citations.length})
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {msg.citations.map((cit) => (
                      <div
                        key={cit.chunkId}
                        className="rounded-xl border border-slate-800 bg-[#070b18] p-2.5 text-[11px]"
                      >
                        <div className="mb-1 flex items-center justify-between font-semibold text-indigo-300">
                          <span className="truncate">
                            Page {cit.pageNumber} — {cit.sectionTitle}
                          </span>
                          <span className="ml-2 shrink-0 text-[10px] text-slate-400">
                            {Math.round(cit.similarity * 100)}%
                          </span>
                        </div>
                        <p className="line-clamp-2 text-slate-400">{cit.excerpt}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          );
        })}

        {loading && (
          <div className="flex items-center gap-2 text-xs text-indigo-300">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            Searching document chunks and generating cited answer...
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 text-xs text-rose-200">
            {error}
          </div>
        )}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void askPdf(question);
        }}
        className="flex gap-2.5 border-t border-slate-800 p-4"
      >
        <input
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask anything about your uploaded PDF or lecture notes..."
          className="flex-1 rounded-xl border border-slate-700/80 bg-[#070b18] px-3.5 py-2.5 text-xs text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
        />
        <button
          type="submit"
          disabled={loading || !question.trim()}
          className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-2.5 text-xs font-semibold text-white transition hover:from-indigo-500 hover:to-violet-500 disabled:opacity-40"
        >
          <Send className="h-3.5 w-3.5" />
          Ask PDF
        </button>
      </form>
    </div>
  );
}
