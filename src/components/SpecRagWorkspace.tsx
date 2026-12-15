"use client";

import React, { useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  CornerDownLeft,
  FileText,
  Loader2,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Plus,
  Search,
  Stethoscope,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import type {
  EngineProvider,
  QueryMode,
  QueryResponse,
  SpecDocument,
} from "@/lib/types";
import { CitationText } from "./CitationBadge";
import { InspectorPanel } from "./InspectorPanel";

interface SpecRagWorkspaceProps {
  initialDocs: SpecDocument[];
  initialEngine: EngineProvider;
  initialStorage: "supabase-pgvector" | "in-memory";
}

const SUGGESTED_QA = [
  "Why does analogRead fail on GPIO4 when Wi-Fi is active?",
  "How do I calculate MQ135 R0 and scale 5V output to 3.3V?",
  "Which ESP32 pins are reserved for internal SPI flash?",
  "Compare MQTT QoS 0, QoS 1, and Keep-Alive timeouts",
];

const SUGGESTED_DIAGNOSIS = [
  "ESP32 brownout detector triggered on Wi-Fi connect",
  "DHT22 sensor returning NaN readings intermittently",
  "MQTT TLS fails with X509 certificate error -0x2700",
  "ESP32 boot fails with invalid header 0xffffffff on GPIO12",
];

function formatEngineLabel(engine: EngineProvider): string {
  switch (engine) {
    case "gemini":
      return "Gemini 2.5";
    case "openai":
      return "GPT-4o-mini";
    case "groq":
      return "Llama 3.3";
    default:
      return "Hybrid Local";
  }
}

export function SpecRagWorkspace({
  initialDocs,
  initialEngine,
  initialStorage,
}: SpecRagWorkspaceProps) {
  const [docs, setDocs] = useState<SpecDocument[]>(initialDocs);
  const [selectedDocId, setSelectedDocId] = useState<string>("all");
  const [mode, setMode] = useState<QueryMode>("qa");
  const [query, setQuery] = useState<string>("");
  const [isQuerying, setIsQuerying] = useState<boolean>(false);
  const [isUploading, setIsUploading] = useState<boolean>(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [queryError, setQueryError] = useState<string | null>(null);
  const [response, setResponse] = useState<QueryResponse | null>(null);
  const [activeCitationId, setActiveCitationId] = useState<string | null>(null);
  const [checkedSteps, setCheckedSteps] = useState<Record<number, boolean>>({});
  const [showPasteModal, setShowPasteModal] = useState<boolean>(false);
  const [pasteTitle, setPasteTitle] = useState<string>("");
  const [pasteCategory, setPasteCategory] = useState<string>("Custom Spec");
  const [pasteContent, setPasteContent] = useState<string>("");
  const [showLeftRail, setShowLeftRail] = useState<boolean>(true);
  const [showRightRail, setShowRightRail] = useState<boolean>(true);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const totalChunks = docs.reduce((acc, d) => acc + d.chunkCount, 0);

  const handleCitationClick = (citId: string) => {
    setActiveCitationId(citId);
    setShowRightRail(true);
    setTimeout(() => {
      const el = document.getElementById(`inspector-${citId}`);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }
    }, 40);
  };

  const runQuery = async (overrideQuery?: string, overrideMode?: QueryMode) => {
    const activeQuery = (overrideQuery ?? query).trim();
    const activeMode = overrideMode ?? mode;
    if (activeQuery.length < 3) {
      setQueryError("Enter at least 3 characters to query the corpus.");
      return;
    }

    setQueryError(null);
    setIsQuerying(true);
    setActiveCitationId(null);
    setCheckedSteps({});

    try {
      const res = await fetch("/api/query", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query: activeQuery,
          docId: selectedDocId,
          mode: activeMode,
          topK: 5,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setQueryError(data.error ?? "Query failed.");
        return;
      }
      setResponse(data as QueryResponse);
      if (data.citations?.[0]?.id) {
        setActiveCitationId(data.citations[0].id);
      }
    } catch {
      setQueryError("Network error while querying SpecRAG API.");
    } finally {
      setIsQuerying(false);
    }
  };

  const handleFileUpload = async (file: File) => {
    setUploadError(null);
    setIsUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch("/api/documents", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        setUploadError(data.error ?? "Failed to upload and index document.");
        return;
      }
      const created = data.document as SpecDocument;
      setDocs((prev) => [created, ...prev]);
      setSelectedDocId(created.id);
    } catch {
      setUploadError("Upload failed. Check format and size (< 10 MB).");
    } finally {
      setIsUploading(false);
    }
  };

  const handlePasteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setUploadError(null);
    setIsUploading(true);
    try {
      const res = await fetch("/api/documents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: pasteTitle,
          category: pasteCategory,
          content: pasteContent,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setUploadError(data.error ?? "Failed to index specification.");
        return;
      }
      const created = data.document as SpecDocument;
      setDocs((prev) => [created, ...prev]);
      setSelectedDocId(created.id);
      setShowPasteModal(false);
      setPasteTitle("");
      setPasteContent("");
    } catch {
      setUploadError("Failed to index custom specification.");
    } finally {
      setIsUploading(false);
    }
  };

  const handleDeleteDoc = async (docId: string) => {
    const res = await fetch(`/api/documents/${docId}`, { method: "DELETE" });
    if (res.ok) {
      setDocs((prev) => prev.filter((d) => d.id !== docId));
      if (selectedDocId === docId) setSelectedDocId("all");
    }
  };

  const activeEngine = response?.engine ?? initialEngine;
  const activeStorage = response?.storage ?? initialStorage;
  const suggestions = mode === "qa" ? SUGGESTED_QA : SUGGESTED_DIAGNOSIS;
  const activeDocTitle =
    selectedDocId === "all"
      ? "All Manuals"
      : docs.find((d) => d.id === selectedDocId)?.title ?? "Selected";

  return (
    <div className="flex min-h-screen flex-col bg-black text-zinc-100 lg:h-screen lg:overflow-hidden">
      {/* Minimalist Architectural Top Bar */}
      <header className="flex h-12 shrink-0 items-center justify-between border-b border-white/[0.08] bg-black/95 px-4 py-2 backdrop-blur-md">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setShowLeftRail((v) => !v)}
            className="rounded-md p-1.5 text-zinc-400 transition hover:bg-white/[0.06] hover:text-white"
            title={showLeftRail ? "Hide library" : "Show library"}
          >
            {showLeftRail ? (
              <PanelLeftClose className="h-4 w-4" />
            ) : (
              <PanelLeftOpen className="h-4 w-4" />
            )}
          </button>

          <div className="flex items-center gap-2.5">
            <span className="flex h-6 w-6 items-center justify-center rounded border border-white/25 bg-white text-[11px] font-bold tracking-tighter text-black">
              SR
            </span>
            <span className="text-sm font-semibold tracking-tight text-white">
              SpecRAG
            </span>
            <span className="hidden text-xs text-zinc-600 sm:inline">/</span>
            <span className="hidden text-xs text-zinc-400 sm:inline">
              Engineering Datasheet &amp; Fault Intelligence
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="hidden items-center gap-3 font-mono text-[11px] text-zinc-500 md:flex">
            <span className="inline-flex items-center gap-1.5 text-zinc-300">
              <span className="h-1.5 w-1.5 rounded-full bg-white" />
              {formatEngineLabel(activeEngine)}
            </span>
            <span>·</span>
            <span>
              {activeStorage === "supabase-pgvector" ? "pgvector" : "in-memory"}
            </span>
            <span>·</span>
            <span className="tabular-nums text-zinc-400">
              {docs.length} docs / {totalChunks} chunks
            </span>
          </div>

          <button
            type="button"
            onClick={() => setShowRightRail((v) => !v)}
            className="rounded-md p-1.5 text-zinc-400 transition hover:bg-white/[0.06] hover:text-white"
            title={showRightRail ? "Hide source inspector" : "Show source inspector"}
          >
            {showRightRail ? (
              <PanelRightClose className="h-4 w-4" />
            ) : (
              <PanelRightOpen className="h-4 w-4" />
            )}
          </button>
        </div>
      </header>

      {/* Seamless Full-Bleed Split Workspace */}
      <div className="flex flex-1 flex-col divide-y divide-white/[0.08] lg:flex-row lg:divide-x lg:divide-y-0 lg:overflow-hidden">
        {/* Left Corpus Rail */}
        {showLeftRail && (
          <aside className="flex w-full shrink-0 flex-col bg-[#050505] lg:w-[290px] xl:w-[310px]">
            <div className="flex items-center justify-between border-b border-white/[0.08] px-4 py-3.5">
              <span className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-zinc-300">
                Corpus
              </span>
              <button
                type="button"
                onClick={() => setShowPasteModal(true)}
                className="inline-flex items-center gap-1 rounded border border-white/[0.12] bg-white/[0.04] px-2 py-1 text-[11px] font-medium text-zinc-200 transition hover:border-white/30 hover:bg-white/[0.09] hover:text-white"
              >
                <Plus className="h-3 w-3" />
                Paste
              </button>
            </div>

            <div className="p-3">
              {/* Dropzone */}
              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const dropped = e.dataTransfer.files?.[0];
                  if (dropped) void handleFileUpload(dropped);
                }}
                onClick={() => fileInputRef.current?.click()}
                className="group cursor-pointer rounded-lg border border-dashed border-white/[0.14] bg-[#0A0A0B] px-3 py-3.5 text-center transition hover:border-white/35 hover:bg-[#101012]"
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,.txt,.md,.log"
                  className="hidden"
                  onChange={(e) => {
                    const selected = e.target.files?.[0];
                    if (selected) void handleFileUpload(selected);
                    e.target.value = "";
                  }}
                />
                {isUploading ? (
                  <div className="flex items-center justify-center gap-2 py-1 text-xs text-white">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Indexing manual...
                  </div>
                ) : (
                  <div className="flex flex-col items-center">
                    <Upload className="mb-1.5 h-4 w-4 text-zinc-400 transition group-hover:text-white" />
                    <p className="text-xs font-medium text-zinc-200">
                      Index PDF, MD, or TXT
                    </p>
                    <p className="mt-0.5 font-mono text-[10px] text-zinc-500">
                      Drag &amp; drop · max 10 MB
                    </p>
                  </div>
                )}
              </div>

              {uploadError && (
                <div className="mt-2.5 rounded-md border border-white/20 bg-white/[0.05] px-3 py-2 text-[11px] text-zinc-200">
                  {uploadError}
                </div>
              )}
            </div>

            <div className="flex-1 space-y-1.5 overflow-y-auto px-3 pb-4">
              <button
                type="button"
                onClick={() => setSelectedDocId("all")}
                className={`flex w-full items-center justify-between rounded-lg border px-3 py-2.5 text-left text-xs transition ${
                  selectedDocId === "all"
                    ? "border-white/40 bg-white text-black"
                    : "border-white/[0.06] bg-[#0A0A0B] text-zinc-300 hover:border-white/[0.16] hover:text-white"
                }`}
              >
                <span className="font-semibold">All Indexed Manuals</span>
                <span
                  className={`font-mono text-[10px] tabular-nums ${
                    selectedDocId === "all" ? "text-zinc-700" : "text-zinc-500"
                  }`}
                >
                  {totalChunks}
                </span>
              </button>

              {docs.map((doc) => {
                const active = selectedDocId === doc.id;
                return (
                  <div
                    key={doc.id}
                    onClick={() => setSelectedDocId(doc.id)}
                    className={`group cursor-pointer rounded-lg border p-3 transition ${
                      active
                        ? "border-white/35 bg-[#141416]"
                        : "border-white/[0.06] bg-[#0A0A0B] hover:border-white/[0.15] hover:bg-[#0F0F11]"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2.5">
                        <FileText
                          className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                            active ? "text-white" : "text-zinc-500"
                          }`}
                        />
                        <div className="min-w-0">
                          <p
                            className={`text-xs font-medium leading-snug ${
                              active ? "text-white" : "text-zinc-200"
                            }`}
                          >
                            {doc.title}
                          </p>
                          <div className="mt-1.5 flex flex-wrap items-center gap-1.5 font-mono text-[10px] text-zinc-500">
                            <span className="rounded bg-white/[0.06] px-1.5 py-0.5 text-zinc-300">
                              {doc.category}
                            </span>
                            <span className="tabular-nums">{doc.pageCount}p</span>
                            <span>·</span>
                            <span className="tabular-nums">
                              {doc.chunkCount}c
                            </span>
                          </div>
                        </div>
                      </div>
                      {!doc.isSample && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleDeleteDoc(doc.id);
                          }}
                          className="rounded p-1 text-zinc-600 opacity-0 transition hover:bg-white/10 hover:text-white group-hover:opacity-100"
                          title="Delete manual"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </aside>
        )}

        {/* Center Immersive Query & Diagnosis Canvas */}
        <main className="bg-amoled-grid flex min-w-0 flex-1 flex-col lg:overflow-hidden">
          {/* Sub-bar: Mode + Scope */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] bg-black/80 px-6 py-3 backdrop-blur-sm">
            <div className="inline-flex rounded-lg border border-white/[0.1] bg-[#0B0B0C] p-0.5">
              <button
                type="button"
                onClick={() => setMode("qa")}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition ${
                  mode === "qa"
                    ? "bg-white text-black shadow-sm"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                <Search className="h-3.5 w-3.5" />
                Ask &amp; Cite
              </button>
              <button
                type="button"
                onClick={() => setMode("diagnosis")}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition ${
                  mode === "diagnosis"
                    ? "bg-white text-black shadow-sm"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                <Stethoscope className="h-3.5 w-3.5" />
                Fault Diagnosis
              </button>
            </div>

            <div className="flex items-center gap-2 font-mono text-[11px] text-zinc-500">
              <span>SCOPE</span>
              <span className="rounded border border-white/[0.1] bg-[#0D0D0E] px-2 py-0.5 text-zinc-200">
                {activeDocTitle}
              </span>
            </div>
          </div>

          {/* Scrollable Editorial Output Stage */}
          <div className="flex-1 overflow-y-auto px-6 py-6">
            <div className="mx-auto max-w-3xl">
              {!response && !isQuerying ? (
                <div className="flex min-h-[360px] flex-col items-center justify-center py-10 text-center">
                  <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-zinc-500">
                    {mode === "qa"
                      ? "Hybrid BM25 + Vector Retrieval"
                      : "Symptom-to-Root-Cause Isolation"}
                  </p>
                  <h2 className="mt-3 text-2xl font-semibold tracking-tight text-white sm:text-3xl">
                    {mode === "qa"
                      ? "Query hardware specs with zero guesswork."
                      : "Isolate faults directly from the datasheet."}
                  </h2>
                  <p className="mt-2.5 max-w-lg text-sm leading-relaxed text-zinc-400">
                    Every statement is anchored to exact page numbers and
                    chunk scores. Pick a starting prompt or type below.
                  </p>

                  <div className="mt-8 grid w-full grid-cols-1 gap-2 sm:grid-cols-2">
                    {suggestions.map((item) => (
                      <button
                        key={item}
                        type="button"
                        onClick={() => {
                          setQuery(item);
                          void runQuery(item, mode);
                        }}
                        className="group flex items-start justify-between gap-3 rounded-lg border border-white/[0.08] bg-[#09090A]/90 p-3.5 text-left text-xs leading-relaxed text-zinc-300 transition hover:border-white/30 hover:bg-[#111113] hover:text-white"
                      >
                        <span>{item}</span>
                        <CornerDownLeft className="mt-0.5 h-3.5 w-3.5 shrink-0 text-zinc-600 transition group-hover:text-white" />
                      </button>
                    ))}
                  </div>
                </div>
              ) : isQuerying ? (
                <div className="flex min-h-[340px] flex-col items-center justify-center gap-3">
                  <Loader2 className="h-5 w-5 animate-spin text-white" />
                  <p className="font-mono text-xs tracking-wide text-zinc-400">
                    Retrieving chunks &amp; verifying citations...
                  </p>
                </div>
              ) : response ? (
                <div className="space-y-6 pb-4">
                  {/* Telemetry Metadata Strip */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] pb-3 font-mono text-[11px] text-zinc-400">
                    <div className="flex items-center gap-3">
                      <span className="rounded bg-white px-2 py-0.5 font-semibold text-black tabular-nums">
                        {(response.confidence * 100).toFixed(0)}% CONFIDENCE
                      </span>
                      <span className="tabular-nums">{response.latencyMs}ms</span>
                    </div>
                    <span className="tabular-nums text-zinc-500">
                      {response.citations.length} cited sources
                    </span>
                  </div>

                  {/* Answer Body */}
                  <div className="rounded-xl border border-white/[0.08] bg-[#09090A]/95 p-5 shadow-2xl">
                    <CitationText
                      text={response.answer}
                      onCitationClick={handleCitationClick}
                    />
                  </div>

                  {/* Interactive Diagnostic Checklist */}
                  {response.mode === "diagnosis" &&
                    response.diagnosisSteps &&
                    response.diagnosisSteps.length > 0 && (
                      <div className="space-y-3">
                        <div className="flex items-center justify-between">
                          <h3 className="font-mono text-[11px] font-medium uppercase tracking-[0.16em] text-zinc-400">
                            Diagnostic Sequence
                          </h3>
                          <span className="font-mono text-[11px] text-zinc-500">
                            Click steps to mark verified
                          </span>
                        </div>

                        {response.diagnosisSteps.map((step) => {
                          const checked = Boolean(checkedSteps[step.step]);

                          return (
                            <div
                              key={step.step}
                              className={`rounded-xl border p-4 transition ${
                                checked
                                  ? "border-white/25 bg-[#0D0D0E] opacity-70"
                                  : "border-white/[0.09] bg-[#09090A]"
                              }`}
                            >
                              <div className="flex items-start justify-between gap-3">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setCheckedSteps((prev) => ({
                                      ...prev,
                                      [step.step]: !prev[step.step],
                                    }))
                                  }
                                  className="flex items-center gap-2.5 text-left"
                                >
                                  <span
                                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition ${
                                      checked
                                        ? "border-white bg-white text-black"
                                        : "border-zinc-600 bg-transparent text-transparent hover:border-zinc-300"
                                    }`}
                                  >
                                    <Check className="h-3 w-3 stroke-[3]" />
                                  </span>
                                  <span
                                    className={`text-sm font-medium ${
                                      checked
                                        ? "text-zinc-400 line-through"
                                        : "text-white"
                                    }`}
                                  >
                                    {step.step}. {step.title}
                                  </span>
                                </button>

                                <span
                                  className={`rounded border px-1.5 py-0.5 font-mono text-[10px] uppercase ${
                                    step.likelihood === "High"
                                      ? "border-white/40 bg-white text-black font-semibold"
                                      : step.likelihood === "Medium"
                                      ? "border-white/20 bg-white/[0.08] text-zinc-200"
                                      : "border-white/[0.08] bg-transparent text-zinc-500"
                                  }`}
                                >
                                  {step.likelihood}
                                </span>
                              </div>

                              <div className="mt-3 space-y-2 pl-7 text-xs leading-relaxed text-zinc-300">
                                <p>
                                  <span className="font-mono text-[11px] uppercase text-zinc-500">
                                    Cause —{" "}
                                  </span>
                                  {step.rootCause}
                                </p>
                                <p>
                                  <span className="font-mono text-[11px] uppercase text-zinc-500">
                                    Verify —{" "}
                                  </span>
                                  {step.checkAction}
                                </p>
                                <p className="rounded border border-white/[0.07] bg-black px-2.5 py-1.5 font-mono text-[11px] text-zinc-200">
                                  Spec: {step.expectedReading}
                                </p>
                                <p>
                                  <span className="font-mono text-[11px] uppercase text-white">
                                    Fix —{" "}
                                  </span>
                                  {step.remediation}
                                </p>
                                <div className="flex flex-wrap gap-1.5 pt-1">
                                  {step.citations.map((cid) => (
                                    <button
                                      key={cid}
                                      type="button"
                                      onClick={() => handleCitationClick(cid)}
                                      className="rounded border border-white/20 bg-white/[0.08] px-1.5 py-0.5 font-mono text-[10px] font-medium text-white transition hover:bg-white hover:text-black"
                                    >
                                      {cid}
                                    </button>
                                  ))}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                </div>
              ) : null}
            </div>
          </div>

          {/* Floating Command Composer Dock */}
          <div className="shrink-0 border-t border-white/[0.08] bg-black/95 px-6 py-4 backdrop-blur-md">
            <div className="mx-auto max-w-3xl space-y-2.5">
              {queryError && (
                <div className="flex items-center gap-2 rounded-lg border border-white/20 bg-[#121214] px-3 py-2 text-xs text-zinc-200">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0 text-white" />
                  {queryError}
                </div>
              )}

              {response && (
                <div className="flex gap-1.5 overflow-x-auto pb-0.5">
                  {suggestions.map((item) => (
                    <button
                      key={item}
                      type="button"
                      onClick={() => {
                        setQuery(item);
                        void runQuery(item, mode);
                      }}
                      className="shrink-0 rounded-full border border-white/[0.08] bg-[#0C0C0D] px-3 py-1 text-[11px] text-zinc-400 transition hover:border-white/25 hover:text-white"
                    >
                      {item}
                    </button>
                  ))}
                </div>
              )}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runQuery();
                }}
                className="relative flex items-end rounded-xl border border-white/[0.14] bg-[#0B0B0D] transition focus-within:border-white/40"
              >
                <textarea
                  rows={2}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      void runQuery();
                    }
                  }}
                  placeholder={
                    mode === "qa"
                      ? "Ask a specification question (Enter to run, Shift+Enter for newline)..."
                      : "Describe the hardware or network symptom to diagnose..."
                  }
                  className="w-full resize-none bg-transparent px-4 py-3 pr-28 text-sm text-white placeholder-zinc-500 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={isQuerying}
                  className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1.5 rounded-lg bg-white px-3.5 py-1.5 text-xs font-semibold text-black transition hover:bg-zinc-200 disabled:opacity-40"
                >
                  {isQuerying ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <CornerDownLeft className="h-3.5 w-3.5" />
                  )}
                  {mode === "qa" ? "Run" : "Diagnose"}
                </button>
              </form>
            </div>
          </div>
        </main>

        {/* Right Source Inspector Rail */}
        {showRightRail && (
          <div className="w-full shrink-0 lg:w-[340px] xl:w-[380px] lg:overflow-hidden">
            <InspectorPanel
              hits={response?.hits ?? []}
              citations={response?.citations ?? []}
              activeCitationId={activeCitationId}
              onSelectCitation={handleCitationClick}
            />
          </div>
        )}
      </div>

      {/* Paste Spec Modal (AMOLED Monochrome) */}
      {showPasteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-xl border border-white/[0.14] bg-[#0B0B0C] p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
              <h3 className="text-sm font-semibold text-white">
                Paste Technical Specification
              </h3>
              <button
                type="button"
                onClick={() => setShowPasteModal(false)}
                className="rounded p-1 text-zinc-400 transition hover:bg-white/[0.08] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handlePasteSubmit} className="mt-4 space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-zinc-400">
                    Document Title
                  </label>
                  <input
                    required
                    value={pasteTitle}
                    onChange={(e) => setPasteTitle(e.target.value)}
                    placeholder="e.g., STM32F4 I2C Errata"
                    className="w-full rounded-lg border border-white/[0.12] bg-black px-3 py-2 text-xs text-white placeholder-zinc-600 focus:border-white/40 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-zinc-400">
                    Category
                  </label>
                  <input
                    value={pasteCategory}
                    onChange={(e) => setPasteCategory(e.target.value)}
                    placeholder="e.g., Embedded / MCU"
                    className="w-full rounded-lg border border-white/[0.12] bg-black px-3 py-2 text-xs text-white placeholder-zinc-600 focus:border-white/40 focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-zinc-400">
                  Markdown / Plaintext Content
                </label>
                <textarea
                  required
                  rows={7}
                  value={pasteContent}
                  onChange={(e) => setPasteContent(e.target.value)}
                  placeholder="Paste datasheet sections, pinout tables, or troubleshooting notes..."
                  className="w-full rounded-lg border border-white/[0.12] bg-black p-3 font-mono text-xs text-white placeholder-zinc-600 focus:border-white/40 focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowPasteModal(false)}
                  className="rounded-lg border border-white/[0.12] px-3 py-1.5 text-xs text-zinc-300 transition hover:bg-white/[0.06]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isUploading}
                  className="rounded-lg bg-white px-4 py-1.5 text-xs font-semibold text-black transition hover:bg-zinc-200 disabled:opacity-50"
                >
                  {isUploading ? "Indexing..." : "Index Specification"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
