"use client";

import React, { useMemo, useState } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import { Bot, Loader2, Send, Sparkles, User } from "lucide-react";
import type { ConceptNode } from "@/lib/types";

interface TutorPanelProps {
  documentId: string;
  concept: ConceptNode;
  suggestedFollowUp?: string;
}

export function TutorPanel({ documentId, concept, suggestedFollowUp }: TutorPanelProps) {
  const [input, setInput] = useState("");

  const transport = useMemo(
    () =>
      new DefaultChatTransport({
        api: "/api/tutor",
        body: {
          documentId,
          conceptId: concept.id,
        },
      }),
    [documentId, concept.id]
  );

  const { messages, sendMessage, status, error } = useChat({
    id: `tutor-${concept.id}`,
    transport,
  });

  const isStreaming = status === "submitted" || status === "streaming";

  async function handleSend(text: string) {
    const trimmed = text.trim();
    if (!trimmed || isStreaming) return;
    setInput("");
    await sendMessage({ text: trimmed });
  }

  return (
    <div className="flex flex-col rounded-2xl border border-indigo-500/20 bg-[#0b1224]/90 shadow-lg shadow-indigo-950/25 backdrop-blur">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 px-5 py-4">
        <div className="flex items-center gap-3">
          <div className="relative flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-md shadow-indigo-500/20">
            <Bot className="h-4 w-4" />
            <span className="absolute -right-0.5 -bottom-0.5 h-2.5 w-2.5 rounded-full border-2 border-[#0b1224] bg-emerald-400" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-white">
              Socratic AI Remediation Tutor
            </h3>
            <p className="text-[11px] text-slate-400">
              Grounded strictly in your retrieved notes for &ldquo;{concept.title}&rdquo;
            </p>
          </div>
        </div>
        {concept.status !== "untested" && (
          <button
            type="button"
            disabled={isStreaming}
            onClick={() =>
              handleSend(
                suggestedFollowUp
                  ? `Walk me through this gap: ${suggestedFollowUp}`
                  : `Help me fix my gaps on ${concept.title} using my notes.`
              )
            }
            className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-400/35 bg-indigo-500/15 px-3 py-1.5 text-xs font-semibold text-indigo-200 transition hover:bg-indigo-500/25 disabled:opacity-50"
          >
            <Sparkles className="h-3.5 w-3.5 text-indigo-300" />
            Coach My Gap
          </button>
        )}
      </div>

      <div className="max-h-80 min-h-[190px] space-y-3.5 overflow-y-auto p-5 text-sm">
        {messages.length === 0 && (
          <div className="space-y-3 rounded-xl border border-dashed border-slate-700/80 bg-[#070b18]/70 p-4 text-xs text-slate-300">
            <p className="text-slate-400">
              Ask a targeted question or pick a quick prompt below to bridge your understanding with inline page citations:
            </p>
            <div className="flex flex-wrap gap-2">
              {[
                `Explain ${concept.title} step-by-step from my notes`,
                "What common exam trap should I watch out for here?",
                "Quiz me with one targeted follow-up question",
              ].map((promptText) => (
                <button
                  key={promptText}
                  type="button"
                  disabled={isStreaming}
                  onClick={() => void handleSend(promptText)}
                  className="rounded-full border border-indigo-500/25 bg-indigo-500/10 px-3 py-1 text-[11px] font-medium text-indigo-200 transition hover:border-indigo-400/50 hover:bg-indigo-500/20 disabled:opacity-50"
                >
                  {promptText}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((msg) => {
          const text = msg.parts
            .filter((p): p is { type: "text"; text: string } => p.type === "text")
            .map((p) => p.text)
            .join("");

          const isUser = msg.role === "user";
          return (
            <div
              key={msg.id}
              className={`flex gap-2.5 ${isUser ? "justify-end" : "justify-start"}`}
            >
              {!isUser && (
                <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-indigo-500/20 text-indigo-300 ring-1 ring-indigo-500/30">
                  <Bot className="h-3.5 w-3.5" />
                </div>
              )}
              <div
                className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-4 py-3 text-xs leading-relaxed ${
                  isUser
                    ? "bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-md shadow-indigo-900/30"
                    : "border border-slate-800 bg-[#070b18]/90 text-slate-200"
                }`}
              >
                {text}
              </div>
              {isUser && (
                <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-800 text-slate-300 ring-1 ring-slate-700">
                  <User className="h-3.5 w-3.5" />
                </div>
              )}
            </div>
          );
        })}

        {isStreaming && (
          <div className="flex items-center gap-2 text-xs text-indigo-300">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            Retrieving relevant excerpts and drafting Socratic guidance...
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 text-xs text-rose-200">
            {error.message}
          </div>
        )}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void handleSend(input);
        }}
        className="flex gap-2.5 border-t border-slate-800/80 p-4"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask why a mechanism works, or test an intuition..."
          className="flex-1 rounded-xl border border-slate-700/80 bg-[#070b18] px-3.5 py-2.5 text-xs text-white placeholder-slate-500 transition focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
        />
        <button
          type="submit"
          disabled={isStreaming || !input.trim()}
          className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:from-indigo-500 hover:to-violet-500 disabled:opacity-40"
        >
          <Send className="h-3.5 w-3.5" />
          Send
        </button>
      </form>
    </div>
  );
}
