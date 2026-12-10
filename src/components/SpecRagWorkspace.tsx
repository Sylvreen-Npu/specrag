"use client";

import React, { useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Database,
  FileText,
  Layers,
  Loader2,
  Plus,
  Search,
  Send,
  Stethoscope,
  Trash2,
  Upload,
  Wrench,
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
  "Why does analogRead fail on GPIO4 when ESP32 Wi-Fi is active?",
  "How do I calculate MQ135 R0 in clean air and scale 5V output to 3.3V?",
  "Which ESP32 pins are reserved for internal SPI flash?",
  "What is the difference between MQTT QoS 0, QoS 1, and Keep-Alive?",
];

const SUGGESTED_DIAGNOSIS = [
  "ESP32 brownout detector was triggered when Wi-Fi connects",
  "DHT22 sensor consistently returning NaN readings",
  "MQTT TLS connection fails with X509 certificate verification error",
  "ESP32 boot fails with invalid header 0xffffffff on GPIO12",
];

function formatEngineLabel(engine: EngineProvider): string {
  switch (engine) {
    case "gemini":
      return "Gemini 2.5 Flash + Hybrid RAG";
    case "openai":
      return "GPT-4o-mini + Hybrid RAG";
    case "groq":
      return "Llama 3.3 (Groq) + Hybrid RAG";
    default:
      return "Local Hybrid Engine (Zero-Config)";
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

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const totalChunks = docs.reduce((acc, d) => acc + d.chunkCount, 0);

  const handleCitationClick = (citId: string) => {
    setActiveCitationId(citId);
    const el = document.getElementById(`inspector-${citId}`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  };

  const runQuery = async (overrideQuery?: string, overrideMode?: QueryMode) => {
    const activeQuery = (overrideQuery ?? query).trim();
    const activeMode = overrideMode ?? mode;
    if (activeQuery.length < 3) {
      setQueryError("Enter at least 3 characters to query the manuals.");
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
      setUploadError("Upload failed. Check file format and size (< 10 MB).");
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
        setUploadError(data.error ?? "Failed to index pasted specification.");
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

  return (
    <div className="flex min-h-screen flex-col bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-slate-900 via-slate-950 to-slate-950">
      {/* Header */}
      <header className="sticky top-0 z-20 border-b border-slate-800/80 bg-slate-950/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-cyan-500/15 ring-1 ring-cyan-500/40">
              <Cpu className="h-5 w-5 text-cyan-400" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-bold tracking-tight text-slate-100">
                  SpecRAG
                </h1>
                <span className="rounded-full bg-cyan-500/10 px-2 py-0.5 font-mono text-[10px] font-medium text-cyan-300 ring-1 ring-cyan-500/30">
                  v1.0
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Technical Manual Q&amp;A &amp; Fault-Diagnosis Assistant
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-800 bg-slate-900/90 px-2.5 py-1 text-slate-300">
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              {formatEngineLabel(activeEngine)}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-800 bg-slate-900/90 px-2.5 py-1 text-slate-300">
              <Database className="h-3 w-3 text-indigo-400" />
              {activeStorage === "supabase-pgvector"
                ? "Supabase pgvector"
                : "Hybrid In-Memory Index"}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-800 bg-slate-900/90 px-2.5 py-1 text-slate-300">
              <Layers className="h-3 w-3 text-cyan-400" />
              {docs.length} manuals · {totalChunks} chunks
            </span>
          </div>
        </div>
      </header>

      {/* Main 3-Column Workstation */}
      <main className="mx-auto grid w-full max-w-[1600px] flex-1 grid-cols-1 gap-4 p-4 lg:grid-cols-12">
        {/* Left Sidebar: Document Library & Ingestion */}
        <section className="flex flex-col gap-3 rounded-xl border border-slate-800/90 bg-slate-900/60 p-3 backdrop-blur lg:col-span-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-100">
              Manual Library
            </h2>
            <button
              type="button"
              onClick={() => setShowPasteModal(true)}
              className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800/80 px-2 py-1 text-xs font-medium text-slate-200 transition hover:border-cyan-500/50 hover:text-cyan-200"
            >
              <Plus className="h-3.5 w-3.5" />
              Paste Spec
            </button>
          </div>

          {/* Upload Zone */}
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const dropped = e.dataTransfer.files?.[0];
              if (dropped) void handleFileUpload(dropped);
            }}
            onClick={() => fileInputRef.current?.click()}
            className="cursor-pointer rounded-lg border border-dashed border-slate-700 bg-slate-950/60 p-3 text-center transition hover:border-cyan-500/60 hover:bg-slate-900/80"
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
              <div className="flex items-center justify-center gap-2 py-2 text-xs text-cyan-300">
                <Loader2 className="h-4 w-4 animate-spin" />
                Chunking &amp; indexing manual...
              </div>
            ) : (
              <>
                <Upload className="mx-auto mb-1.5 h-5 w-5 text-cyan-400" />
                <p className="text-xs font-medium text-slate-200">
                  Drop PDF, MD, or TXT datasheet
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  Page-preserving chunker · Max 10 MB
                </p>
              </>
            )}
          </div>

          {uploadError && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-950/40 px-3 py-2 text-xs text-rose-200">
              {uploadError}
            </div>
          )}

          {/* Document Scope Selector */}
          <div className="flex-1 space-y-2 overflow-y-auto pr-0.5">
            <button
              type="button"
              onClick={() => setSelectedDocId("all")}
              className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left text-xs transition ${
                selectedDocId === "all"
                  ? "border-cyan-500/60 bg-cyan-500/10 text-cyan-100"
                  : "border-slate-800 bg-slate-950/50 text-slate-300 hover:border-slate-700"
              }`}
            >
              <span className="font-semibold">All Indexed Manuals</span>
              <span className="font-mono text-[11px] text-slate-400">
                {totalChunks} chunks
              </span>
            </button>

            {docs.map((doc) => {
              const active = selectedDocId === doc.id;
              return (
                <div
                  key={doc.id}
                  onClick={() => setSelectedDocId(doc.id)}
                  className={`group cursor-pointer rounded-lg border p-2.5 transition ${
                    active
                      ? "border-cyan-500/60 bg-cyan-500/10"
                      : "border-slate-800 bg-slate-950/50 hover:border-slate-700"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2">
                      <FileText
                        className={`mt-0.5 h-4 w-4 shrink-0 ${
                          active ? "text-cyan-400" : "text-slate-400"
                        }`}
                      />
                      <div>
                        <p className="text-xs font-semibold text-slate-100">
                          {doc.title}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 font-mono text-[10px] text-slate-400">
                          <span className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-300">
                            {doc.category}
                          </span>
                          <span>{doc.pageCount}p</span>
                          <span>·</span>
                          <span>{doc.chunkCount} chunks</span>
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
                        className="rounded p-1 text-slate-500 opacity-0 transition hover:bg-rose-500/20 hover:text-rose-300 group-hover:opacity-100"
                        title="Remove uploaded manual"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                  <p className="mt-2 line-clamp-2 text-[11px] leading-relaxed text-slate-400">
                    {doc.summary}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Center Studio: Query & Diagnosis */}
        <section className="flex flex-col gap-3 rounded-xl border border-slate-800/90 bg-slate-900/60 p-4 backdrop-blur lg:col-span-5">
          {/* Mode Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
            <div className="inline-flex rounded-lg border border-slate-800 bg-slate-950 p-1">
              <button
                type="button"
                onClick={() => setMode("qa")}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition ${
                  mode === "qa"
                    ? "bg-cyan-500/20 text-cyan-200 ring-1 ring-cyan-500/40"
                    : "text-slate-400 hover:text-slate-200"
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
                    ? "bg-amber-500/20 text-amber-200 ring-1 ring-amber-500/40"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <Stethoscope className="h-3.5 w-3.5" />
                Fault Diagnosis
              </button>
            </div>

            <span className="font-mono text-[11px] text-slate-400">
              Scope:{" "}
              <strong className="text-slate-200">
                {selectedDocId === "all"
                  ? "All Manuals"
                  : docs.find((d) => d.id === selectedDocId)?.title ?? "Selected"}
              </strong>
            </span>
          </div>

          {/* Query Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void runQuery();
            }}
            className="space-y-2"
          >
            <div className="relative">
              <textarea
                rows={3}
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
                    ? "Ask a technical spec question (e.g., GPIO strapping pins, ADC2 Wi-Fi constraint, MQTT QoS)..."
                    : "Describe a hardware or network fault symptom (e.g., Brownout reset on Wi-Fi TX, DHT22 returning NaN)..."
                }
                className="w-full resize-none rounded-lg border border-slate-700 bg-slate-950/80 p-3 pr-24 text-sm text-slate-100 placeholder-slate-500 focus:border-cyan-500 focus:outline-none focus:ring-1 focus:ring-cyan-500/50"
              />
              <button
                type="submit"
                disabled={isQuerying}
                className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1.5 rounded-md bg-cyan-500 px-3 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-cyan-400 disabled:opacity-50"
              >
                {isQuerying ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
                {mode === "qa" ? "Query" : "Diagnose"}
              </button>
            </div>
          </form>

          {/* Suggested Prompts */}
          <div className="flex flex-wrap gap-1.5">
            {suggestions.map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => {
                  setQuery(item);
                  void runQuery(item, mode);
                }}
                className="rounded-md border border-slate-800 bg-slate-950/70 px-2.5 py-1 text-left text-[11px] text-slate-300 transition hover:border-cyan-500/40 hover:text-cyan-200"
              >
                {item}
              </button>
            ))}
          </div>

          {queryError && (
            <div className="flex items-center gap-2 rounded-lg border border-rose-500/40 bg-rose-950/40 px-3 py-2 text-xs text-rose-200">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              {queryError}
            </div>
          )}

          {/* Output Area */}
          <div className="flex-1 overflow-y-auto rounded-lg border border-slate-800/80 bg-slate-950/50 p-4">
            {!response && !isQuerying ? (
              <div className="flex h-full min-h-[260px] flex-col items-center justify-center text-center">
                <Wrench className="mb-2 h-7 w-7 text-slate-600" />
                <p className="text-sm font-medium text-slate-300">
                  Ready for Grounded Spec Retrieval
                </p>
                <p className="mt-1 max-w-md text-xs leading-relaxed text-slate-500">
                  Select a prompt above or ask your own question. Every answer
                  links directly to page-numbered chunks in the Right Inspector.
                </p>
              </div>
            ) : isQuerying ? (
              <div className="flex h-full min-h-[240px] flex-col items-center justify-center gap-2 text-xs text-cyan-300">
                <Loader2 className="h-6 w-6 animate-spin" />
                Running hybrid BM25 + vector search &amp; citation synthesis...
              </div>
            ) : response ? (
              <div className="space-y-4">
                {/* Metrics Strip */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5 font-mono text-[11px]">
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-emerald-500/15 px-2 py-0.5 text-emerald-300 ring-1 ring-emerald-500/30">
                      Confidence {(response.confidence * 100).toFixed(0)}%
                    </span>
                    <span className="text-slate-400">
                      {response.latencyMs} ms
                    </span>
                  </div>
                  <span className="text-slate-400">
                    {response.citations.length} grounded citations
                  </span>
                </div>

                {/* Grounded Summary / Answer */}
                <CitationText
                  text={response.answer}
                  onCitationClick={handleCitationClick}
                />

                {/* Fault Diagnosis Checklist */}
                {response.mode === "diagnosis" &&
                  response.diagnosisSteps &&
                  response.diagnosisSteps.length > 0 && (
                    <div className="space-y-2.5 pt-2">
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-amber-300">
                        Diagnostic Checklist
                      </h3>
                      {response.diagnosisSteps.map((step) => {
                        const checked = Boolean(checkedSteps[step.step]);
                        const badgeColor =
                          step.likelihood === "High"
                            ? "bg-rose-500/15 text-rose-300 ring-rose-500/40"
                            : step.likelihood === "Medium"
                            ? "bg-amber-500/15 text-amber-300 ring-amber-500/40"
                            : "bg-slate-700/40 text-slate-300 ring-slate-600";

                        return (
                          <div
                            key={step.step}
                            className={`rounded-lg border p-3 transition ${
                              checked
                                ? "border-emerald-500/40 bg-emerald-950/20"
                                : "border-slate-800 bg-slate-900/70"
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  setCheckedSteps((prev) => ({
                                    ...prev,
                                    [step.step]: !prev[step.step],
                                  }))
                                }
                                className="flex items-center gap-2 text-left"
                              >
                                <CheckCircle2
                                  className={`h-4 w-4 shrink-0 ${
                                    checked
                                      ? "text-emerald-400"
                                      : "text-slate-500"
                                  }`}
                                />
                                <span
                                  className={`text-xs font-semibold ${
                                    checked
                                      ? "text-emerald-200 line-through"
                                      : "text-slate-100"
                                  }`}
                                >
                                  Step {step.step}: {step.title}
                                </span>
                              </button>
                              <span
                                className={`rounded px-1.5 py-0.5 font-mono text-[10px] ring-1 ${badgeColor}`}
                              >
                                {step.likelihood}
                              </span>
                            </div>

                            <div className="mt-2 space-y-1.5 pl-6 text-xs text-slate-300">
                              <p>
                                <span className="font-semibold text-slate-400">
                                  Root cause:{" "}
                                </span>
                                {step.rootCause}
                              </p>
                              <p>
                                <span className="font-semibold text-slate-400">
                                  Check:{" "}
                                </span>
                                {step.checkAction}
                              </p>
                              <p className="font-mono text-[11px] text-cyan-300/90">
                                Spec limit: {step.expectedReading}
                              </p>
                              <p>
                                <span className="font-semibold text-emerald-300">
                                  Fix:{" "}
                                </span>
                                {step.remediation}
                              </p>
                              <div className="flex flex-wrap gap-1 pt-1">
                                {step.citations.map((cid) => (
                                  <button
                                    key={cid}
                                    type="button"
                                    onClick={() => handleCitationClick(cid)}
                                    className="rounded bg-cyan-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-cyan-300 ring-1 ring-cyan-500/40 hover:bg-cyan-500/30"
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
        </section>

        {/* Right Panel: Retrieval Inspector */}
        <div className="lg:col-span-4">
          <InspectorPanel
            hits={response?.hits ?? []}
            citations={response?.citations ?? []}
            activeCitationId={activeCitationId}
            onSelectCitation={handleCitationClick}
          />
        </div>
      </main>

      {/* Paste Custom Spec Modal */}
      {showPasteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-xl border border-slate-700 bg-slate-900 p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-sm font-semibold text-slate-100">
                Paste Technical Specification
              </h3>
              <button
                type="button"
                onClick={() => setShowPasteModal(false)}
                className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handlePasteSubmit} className="mt-4 space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-300">
                    Document Title
                  </label>
                  <input
                    required
                    value={pasteTitle}
                    onChange={(e) => setPasteTitle(e.target.value)}
                    placeholder="e.g., STM32F4 I2C Errata"
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100 focus:border-cyan-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-300">
                    Category
                  </label>
                  <input
                    value={pasteCategory}
                    onChange={(e) => setPasteCategory(e.target.value)}
                    placeholder="e.g., Embedded / MCU"
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100 focus:border-cyan-500 focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">
                  Markdown / Plaintext Content
                </label>
                <textarea
                  required
                  rows={7}
                  value={pasteContent}
                  onChange={(e) => setPasteContent(e.target.value)}
                  placeholder="Paste datasheet sections, pinout notes, or troubleshooting logs..."
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 p-3 font-mono text-xs text-slate-100 focus:border-cyan-500 focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowPasteModal(false)}
                  className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isUploading}
                  className="rounded-lg bg-cyan-500 px-4 py-1.5 text-xs font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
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
