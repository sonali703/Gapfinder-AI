"use client";

import React, { useEffect, useMemo, useState } from "react";
import { FileText, Loader2, Search } from "lucide-react";
import type { ChunkRecord, DocumentRecord } from "@/lib/types";

interface SourceMaterialViewerProps {
  documentId: string;
  documentTitle: string;
}

type StoredChunk = Omit<ChunkRecord, "embedding">;

export function SourceMaterialViewer({
  documentId,
  documentTitle,
}: SourceMaterialViewerProps) {
  const [docMeta, setDocMeta] = useState<DocumentRecord | null>(null);
  const [chunks, setChunks] = useState<StoredChunk[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(`/api/documents?id=${encodeURIComponent(documentId)}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Failed to load uploaded file.");
        if (!cancelled) {
          setDocMeta(data.document);
          setChunks(data.chunks ?? []);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load uploaded file.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [documentId]);

  const filteredChunks = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return chunks;
    return chunks.filter(
      (c) =>
        c.content.toLowerCase().includes(q) ||
        c.sectionTitle.toLowerCase().includes(q) ||
        `page ${c.pageNumber}`.includes(q)
    );
  }, [chunks, query]);

  return (
    <div className="animate-fade-up rounded-2xl border border-indigo-500/25 bg-[#0b1224]/95 p-6 shadow-xl shadow-indigo-950/30 backdrop-blur">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-blue-600 text-white shadow-md shadow-indigo-600/25">
            <FileText className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-white">
              Uploaded Study Material Viewer
            </h2>
            <p className="text-xs text-slate-400">
              {documentTitle} • {docMeta?.sourceType.toUpperCase() ?? "DOCUMENT"} •{" "}
              {chunks.length} indexed chunks
            </p>
          </div>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute top-2.5 left-3 h-3.5 w-3.5 text-slate-500" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter pages or text..."
            className="w-full rounded-xl border border-slate-700/80 bg-[#070b18] py-2 pr-3 pl-8 text-xs text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
          />
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-12 text-xs text-slate-400">
          <Loader2 className="mr-2 h-4 w-4 animate-spin text-indigo-400" />
          Loading uploaded document chunks...
        </div>
      ) : error ? (
        <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-4 text-xs text-rose-200">
          {error}
        </div>
      ) : filteredChunks.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-800 bg-[#070b18]/60 p-8 text-center text-xs text-slate-400">
          No matching chunks found in this uploaded file.
        </div>
      ) : (
        <div className="max-h-[540px] space-y-3 overflow-y-auto pr-1">
          {filteredChunks.map((chunk) => (
            <div
              key={chunk.id}
              className="rounded-xl border border-slate-800 bg-[#070b18]/90 p-4 text-xs"
            >
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <span className="rounded-full border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-0.5 font-semibold text-indigo-300">
                  Page {chunk.pageNumber} — {chunk.sectionTitle}
                </span>
                <span className="text-[11px] text-slate-500">
                  Chunk #{chunk.chunkIndex + 1} • ~{chunk.tokenEstimate} tokens
                </span>
              </div>
              <p className="whitespace-pre-wrap leading-relaxed text-slate-200">
                {chunk.content}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
