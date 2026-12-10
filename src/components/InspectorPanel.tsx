"use client";

import React from "react";
import { BookOpen, FileSearch, Sparkles } from "lucide-react";
import type { CitationRef, RetrievalHit } from "@/lib/types";

interface InspectorPanelProps {
  hits: RetrievalHit[];
  citations: CitationRef[];
  activeCitationId: string | null;
  onSelectCitation: (citationId: string) => void;
}

function HighlightedSnippet({
  content,
  terms,
}: {
  content: string;
  terms: string[];
}) {
  if (terms.length === 0) {
    return <span>{content}</span>;
  }

  const escaped = terms
    .slice(0, 12)
    .map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const regex = new RegExp(`(${escaped.join("|")})`, "gi");
  const parts = content.split(regex);

  return (
    <>
      {parts.map((part, idx) => {
        const isMatch = terms.some(
          (t) => t.toLowerCase() === part.toLowerCase()
        );
        return isMatch ? (
          <mark
            key={idx}
            className="rounded bg-amber-400/20 px-0.5 text-amber-200 ring-1 ring-amber-400/30"
          >
            {part}
          </mark>
        ) : (
          <React.Fragment key={idx}>{part}</React.Fragment>
        );
      })}
    </>
  );
}

export function InspectorPanel({
  hits,
  citations,
  activeCitationId,
  onSelectCitation,
}: InspectorPanelProps) {
  return (
    <aside className="flex h-full flex-col rounded-xl border border-slate-800/90 bg-slate-900/60 backdrop-blur">
      <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
        <div className="flex items-center gap-2">
          <FileSearch className="h-4 w-4 text-cyan-400" />
          <h2 className="text-sm font-semibold text-slate-100">
            Retrieval &amp; Citation Inspector
          </h2>
        </div>
        <span className="rounded-full bg-slate-800 px-2 py-0.5 font-mono text-[11px] text-slate-300">
          {hits.length} chunks
        </span>
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto p-3">
        {hits.length === 0 ? (
          <div className="flex h-full min-h-[240px] flex-col items-center justify-center rounded-lg border border-dashed border-slate-800 p-6 text-center">
            <Sparkles className="mb-2 h-6 w-6 text-slate-500" />
            <p className="text-sm font-medium text-slate-300">
              No retrieval trace yet
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Run a question or fault symptom to inspect hybrid BM25 + vector
              chunk scores and exact page citations.
            </p>
          </div>
        ) : (
          hits.map((hit, idx) => {
            const cit = citations[idx];
            const citId = cit?.id ?? `C${idx + 1}`;
            const isSelected = activeCitationId === citId;

            return (
              <div
                key={hit.chunk.id}
                id={`inspector-${citId}`}
                onClick={() => onSelectCitation(citId)}
                className={`cursor-pointer rounded-lg border p-3 transition ${
                  isSelected
                    ? "border-cyan-400/70 bg-cyan-950/25 shadow-lg shadow-cyan-950/30"
                    : "border-slate-800 bg-slate-950/60 hover:border-slate-700"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-cyan-500/20 px-1.5 py-0.5 font-mono text-xs font-semibold text-cyan-300 ring-1 ring-cyan-500/40">
                      {citId}
                    </span>
                    <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[11px] text-slate-300">
                      Page {hit.chunk.pageNumber}
                    </span>
                  </div>
                  <span className="font-mono text-xs font-semibold text-emerald-400">
                    {(hit.combinedScore * 100).toFixed(0)}% match
                  </span>
                </div>

                <div className="mt-2 flex items-center gap-1.5 text-xs font-medium text-slate-200">
                  <BookOpen className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  <span className="truncate">{hit.chunk.docTitle}</span>
                </div>
                <p className="mt-0.5 text-[11px] font-medium text-cyan-300/90">
                  § {hit.chunk.sectionHeading}
                </p>

                <div className="mt-2.5 grid grid-cols-2 gap-2 rounded bg-slate-900/90 p-2 font-mono text-[10px] text-slate-400">
                  <div>
                    <div className="flex justify-between">
                      <span>Vector</span>
                      <span className="text-slate-200">
                        {(hit.vectorScore * 100).toFixed(0)}%
                      </span>
                    </div>
                    <div className="mt-1 h-1 w-full overflow-hidden rounded bg-slate-800">
                      <div
                        className="h-full bg-indigo-400"
                        style={{ width: `${Math.min(100, hit.vectorScore * 100)}%` }}
                      />
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between">
                      <span>BM25</span>
                      <span className="text-slate-200">
                        {(hit.bm25Score * 100).toFixed(0)}%
                      </span>
                    </div>
                    <div className="mt-1 h-1 w-full overflow-hidden rounded bg-slate-800">
                      <div
                        className="h-full bg-amber-400"
                        style={{ width: `${Math.min(100, hit.bm25Score * 100)}%` }}
                      />
                    </div>
                  </div>
                </div>

                <p className="mt-2.5 whitespace-pre-line font-mono text-[11px] leading-relaxed text-slate-300">
                  <HighlightedSnippet
                    content={hit.chunk.content}
                    terms={hit.matchedTerms}
                  />
                </p>
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
}
