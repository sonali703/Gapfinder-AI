"use client";

import React, { useState } from "react";
import { BookOpen, FileText, FileUp, Loader2, Sparkles, Upload } from "lucide-react";
import { SAMPLE_MATERIALS } from "@/lib/sample-material";

interface IngestPanelProps {
  onIngested: (documentId: string) => void;
  aiConfigured: boolean;
}

export function IngestPanel({ onIngested, aiConfigured }: IngestPanelProps) {
  const [mode, setMode] = useState<"sample" | "upload" | "paste">("upload");
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSampleIngest(sampleId: string) {
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/ingest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sampleId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Ingestion failed.");
      onIngested(data.document.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load sample material.");
    } finally {
      setLoading(false);
    }
  }

  async function handlePasteIngest(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/ingest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, content }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Ingestion failed.");
      setTitle("");
      setContent("");
      onIngested(data.document.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to ingest notes.");
    } finally {
      setLoading(false);
    }
  }

  async function handleFileIngest(e: React.FormEvent) {
    e.preventDefault();
    if (!file) {
      setError("Please select or drop a PDF, Markdown, or text file.");
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      if (title.trim()) formData.append("title", title.trim());
      const res = await fetch("/api/ingest", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "File ingestion failed.");
      setFile(null);
      setTitle("");
      onIngested(data.document.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to ingest file.");
    } finally {
      setLoading(false);
    }
  }

  function handleDrop(e: React.DragEvent<HTMLLabelElement>) {
    e.preventDefault();
    setIsDragging(false);
    const dropped = e.dataTransfer.files?.[0];
    if (dropped) {
      setFile(dropped);
      setError(null);
    }
  }

  return (
    <div className="animate-fade-up rounded-2xl border border-indigo-500/25 bg-[#0b1224]/95 p-6 shadow-xl shadow-indigo-950/30 backdrop-blur">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-md shadow-indigo-500/25">
            <FileUp className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-white">
              Knowledge Ingestion Studio
            </h2>
            <p className="text-xs text-slate-400">
              Extracts pages &amp; headings, builds vector + BM25 chunks, and maps testable concepts
            </p>
          </div>
        </div>

        <div className="inline-flex rounded-xl border border-slate-800 bg-[#070b18] p-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setMode("upload")}
            className={`rounded-lg px-3.5 py-1.5 transition ${
              mode === "upload"
                ? "bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-sm"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            Upload PDF / MD
          </button>
          <button
            type="button"
            onClick={() => setMode("sample")}
            className={`rounded-lg px-3.5 py-1.5 transition ${
              mode === "sample"
                ? "bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-sm"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            Sample Courses
          </button>
          <button
            type="button"
            onClick={() => setMode("paste")}
            className={`rounded-lg px-3.5 py-1.5 transition ${
              mode === "paste"
                ? "bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-sm"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            Paste Notes
          </button>
        </div>
      </div>

      {error && (
        <div className="mb-4 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
          {error}
        </div>
      )}

      {mode === "upload" && (
        <form onSubmit={handleFileIngest} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-300">
              Study Deck Title (optional)
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Operating Systems Midterm Notes"
              className="w-full rounded-xl border border-slate-700/80 bg-[#070b18] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 transition focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <label
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed p-8 text-center transition ${
              isDragging
                ? "border-indigo-400 bg-indigo-500/15"
                : "border-indigo-500/30 bg-[#070b18]/80 hover:border-indigo-400/60 hover:bg-indigo-950/30"
            }`}
          >
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-500/15 text-indigo-400 ring-1 ring-indigo-500/30">
              <Upload className="h-6 w-6" />
            </div>
            <span className="text-sm font-semibold text-white">
              {file ? file.name : "Drag & drop your PDF, Markdown (.md), or .txt file"}
            </span>
            <span className="mt-1 text-xs text-slate-400">
              {file
                ? `${(file.size / 1024).toFixed(1)} KB ready to index`
                : "or click to browse — page numbers & section headings are preserved for RAG citations"}
            </span>
            <input
              type="file"
              accept=".pdf,.md,.txt,application/pdf,text/plain,text/markdown"
              className="hidden"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            />
          </label>

          <button
            type="submit"
            disabled={loading || !file || !aiConfigured}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-5 py-2.5 text-xs font-semibold text-white shadow-md shadow-indigo-600/25 transition hover:from-indigo-500 hover:to-violet-500 disabled:cursor-not-allowed disabled:opacity-45"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Parsing, Embedding &amp; Extracting Concepts...
              </>
            ) : (
              <>
                <Upload className="h-4 w-4" />
                Ingest &amp; Build Knowledge Map
              </>
            )}
          </button>
        </form>
      )}

      {mode === "sample" && (
        <div className="grid gap-4 sm:grid-cols-2">
          {SAMPLE_MATERIALS.map((sample) => (
            <div
              key={sample.id}
              className="group flex flex-col justify-between rounded-2xl border border-slate-800 bg-[#070b18]/90 p-5 transition hover:border-indigo-500/45 hover:bg-indigo-950/20"
            >
              <div>
                <div className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-300">
                  <BookOpen className="h-3 w-3" />
                  1-Click Sample Deck
                </div>
                <h3 className="text-sm font-bold text-white group-hover:text-indigo-200">
                  {sample.title}
                </h3>
                <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-slate-400">
                  {sample.content.replace(/#/g, "").slice(0, 150)}...
                </p>
              </div>
              <button
                type="button"
                disabled={loading || !aiConfigured}
                onClick={() => handleSampleIngest(sample.id)}
                className="mt-4 inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-2.5 text-xs font-semibold text-white shadow-md shadow-indigo-600/20 transition hover:from-indigo-500 hover:to-violet-500 disabled:cursor-not-allowed disabled:opacity-45"
              >
                {loading ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Chunking &amp; Extracting Concepts...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-3.5 w-3.5" />
                    Index &amp; Start Gap Diagnosis
                  </>
                )}
              </button>
            </div>
          ))}
        </div>
      )}

      {mode === "paste" && (
        <form onSubmit={handlePasteIngest} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-300">
              Material Title
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Macroeconomics Chapter 4: Monetary Policy"
              className="w-full rounded-xl border border-slate-700/80 bg-[#070b18] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-300">
              Lecture Notes or Textbook Excerpt (Markdown headings `#` improve chunking)
            </label>
            <textarea
              rows={6}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="# Section Title&#10;Paste your notes here..."
              className="w-full rounded-xl border border-slate-700/80 bg-[#070b18] p-3.5 text-sm text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>
          <button
            type="submit"
            disabled={loading || content.trim().length < 80 || !aiConfigured}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-5 py-2.5 text-xs font-semibold text-white shadow-md shadow-indigo-600/25 transition hover:from-indigo-500 hover:to-violet-500 disabled:cursor-not-allowed disabled:opacity-45"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Chunking &amp; Embedding Notes...
              </>
            ) : (
              <>
                <FileText className="h-4 w-4" />
                Analyze &amp; Build Gap Map
              </>
            )}
          </button>
        </form>
      )}
    </div>
  );
}
