"use client";

import React from "react";

interface CitationTextProps {
  text: string;
  onCitationClick: (citationId: string) => void;
}

export function CitationText({ text, onCitationClick }: CitationTextProps) {
  const lines = text.split("\n");

  const renderInline = (line: string, lineIdx: number) => {
    const parts = line.split(/(\*\*\[C\d+\]\*\*|\[C\d+\]|\*\*[^*]+\*\*)/g);
    return parts.map((part, idx) => {
      const citMatch = part.match(/^(?:\*\*)?\[(C\d+)\](?:\*\*)?$/);
      if (citMatch) {
        const citId = citMatch[1];
        return (
          <button
            key={`${lineIdx}-${idx}`}
            type="button"
            onClick={() => onCitationClick(citId)}
            className="mx-0.5 inline-flex items-center rounded bg-cyan-500/15 px-1.5 py-0.5 font-mono text-xs font-semibold text-cyan-300 ring-1 ring-cyan-500/40 transition hover:bg-cyan-500/30 hover:text-cyan-100"
            title={`Jump to source ${citId}`}
          >
            {citId}
          </button>
        );
      }

      if (part.startsWith("**") && part.endsWith("**")) {
        return (
          <strong key={`${lineIdx}-${idx}`} className="font-semibold text-slate-100">
            {part.slice(2, -2)}
          </strong>
        );
      }

      return <React.Fragment key={`${lineIdx}-${idx}`}>{part}</React.Fragment>;
    });
  };

  return (
    <div className="space-y-2 text-sm leading-relaxed text-slate-200">
      {lines.map((line, i) => {
        const trimmed = line.trim();
        if (!trimmed) return <div key={i} className="h-1" />;
        if (trimmed.startsWith("- ")) {
          return (
            <div key={i} className="flex gap-2 pl-1">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-cyan-400" />
              <p className="flex-1">{renderInline(trimmed.slice(2), i)}</p>
            </div>
          );
        }
        return <p key={i}>{renderInline(trimmed, i)}</p>;
      })}
    </div>
  );
}
