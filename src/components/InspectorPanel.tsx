"use client";

import React from "react";
import { ArrowUpRight, BookOpen, FileSearch } from "lucide-react";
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
            className="rounded-sm bg-white/15 px-1 py-0.5 text-white underline decoration-white/30 underline-offset-2"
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
    <aside className="flex h-full flex-col bg-[#050505]">
      <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-3.5">
        <div className="flex items-center gap-2">
          <FileSearch className="h-3.5 w-3.5 text-zinc-400" />
          <h2 className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-zinc-300">
            Source Evidence
          </h2>
        </div>
        <span className="font-mono text-[11px] tabular-nums text-zinc-500">
          {hits.length > 0 ? `${hits.length} chunks` : "standby"}
        </span>
      </div>

      <div className="flex-1 space-y-2.5 overflow-y-auto p-4">
        {hits.length === 0 ? (
          <div className="flex h-full min-h-[260px] flex-col items-center justify-center px-6 text-center">
            <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-full border border-white/[0.08] bg-[#0D0D0E]">
              <FileSearch className="h-4 w-4 text-zinc-500" />
            </div>
            <p className="text-xs font-medium text-zinc-300">
              No active retrieval trace
            </p>
            <p className="mt-1.5 max-w-[240px] text-[11px] leading-relaxed text-zinc-500">
              Submit a specification query or fault symptom to inspect ranked
              chunks, hybrid BM25/vector weights, and page references.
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
                className={`group cursor-pointer rounded-lg border p-3.5 transition-all duration-150 ${
                  isSelected
                    ? "border-white/40 bg-[#121214] shadow-[0_0_0_1px_rgba(255,255,255,0.12)]"
                    : "border-white/[0.07] bg-[#0A0A0B] hover:border-white/[0.16] hover:bg-[#0E0E10]"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded px-1.5 py-0.5 font-mono text-[11px] font-semibold transition ${
                        isSelected
                          ? "bg-white text-black"
                          : "bg-white/[0.08] text-zinc-200"
                      }`}
                    >
                      {citId}
                    </span>
                    <span className="font-mono text-[11px] text-zinc-400">
                      p.{hit.chunk.pageNumber}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 font-mono text-[11px] tabular-nums">
                    <span className="text-white">
                      {(hit.combinedScore * 100).toFixed(0)}%
                    </span>
                    <ArrowUpRight className="h-3 w-3 text-zinc-600 transition group-hover:text-zinc-300" />
                  </div>
                </div>

                <div className="mt-2.5 flex items-center gap-1.5 text-xs font-medium text-zinc-200">
                  <BookOpen className="h-3 w-3 shrink-0 text-zinc-500" />
                  <span className="truncate">{hit.chunk.docTitle}</span>
                </div>
                <p className="mt-0.5 truncate font-mono text-[10px] text-zinc-500">
                  § {hit.chunk.sectionHeading}
                </p>

                {/* Monochrome Vector vs BM25 breakdown */}
                <div className="mt-3 grid grid-cols-2 gap-3 border-y border-white/[0.06] py-2 font-mono text-[10px] text-zinc-400">
                  <div>
                    <div className="flex justify-between">
                      <span className="text-zinc-500">VEC</span>
                      <span className="tabular-nums text-zinc-200">
                        {(hit.vectorScore * 100).toFixed(0)}%
                      </span>
                    </div>
                    <div className="mt-1 h-[2px] w-full overflow-hidden rounded-full bg-white/[0.08]">
                      <div
                        className="h-full bg-white"
                        style={{
                          width: `${Math.min(100, hit.vectorScore * 100)}%`,
                        }}
                      />
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between">
                      <span className="text-zinc-500">BM25</span>
                      <span className="tabular-nums text-zinc-200">
                        {(hit.bm25Score * 100).toFixed(0)}%
                      </span>
                    </div>
                    <div className="mt-1 h-[2px] w-full overflow-hidden rounded-full bg-white/[0.08]">
                      <div
                        className="h-full bg-zinc-400"
                        style={{
                          width: `${Math.min(100, hit.bm25Score * 100)}%`,
                        }}
                      />
                    </div>
                  </div>
                </div>

                <p className="mt-2.5 whitespace-pre-line font-mono text-[11px] leading-relaxed text-zinc-400">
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
