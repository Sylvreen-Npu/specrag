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
            className="mx-1 inline-flex items-center rounded border border-white/20 bg-white/[0.08] px-1.5 py-0.5 font-mono text-[11px] font-medium text-white transition hover:border-white hover:bg-white hover:text-black"
            title={`Inspect source ${citId}`}
          >
            {citId}
          </button>
        );
      }

      if (part.startsWith("**") && part.endsWith("**")) {
        return (
          <strong key={`${lineIdx}-${idx}`} className="font-semibold text-white">
            {part.slice(2, -2)}
          </strong>
        );
      }

      return <React.Fragment key={`${lineIdx}-${idx}`}>{part}</React.Fragment>;
    });
  };

  return (
    <div className="space-y-3 text-[14px] leading-7 text-zinc-300">
      {lines.map((line, i) => {
        const trimmed = line.trim();
        if (!trimmed) return <div key={i} className="h-1" />;
        if (trimmed.startsWith("- ")) {
          return (
            <div key={i} className="flex gap-3 pl-1">
              <span className="mt-3 h-1 w-1 shrink-0 rounded-full bg-zinc-400" />
              <p className="flex-1">{renderInline(trimmed.slice(2), i)}</p>
            </div>
          );
        }
        return <p key={i}>{renderInline(trimmed, i)}</p>;
      })}
    </div>
  );
}
