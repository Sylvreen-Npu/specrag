import { NextRequest, NextResponse } from "next/server";
import { buildCitations, generateGroundedResponse } from "@/lib/ai";
import { searchSpecChunks } from "@/lib/store";
import type { QueryMode, QueryResponse } from "@/lib/types";

export async function POST(req: NextRequest) {
  const startedAt = performance.now();

  try {
    const body = (await req.json()) as {
      query?: string;
      docId?: string;
      mode?: QueryMode;
      topK?: number;
    };

    const query = body.query?.trim();
    if (!query || query.length < 3) {
      return NextResponse.json(
        { error: "Please enter a technical question or fault symptom (at least 3 characters)." },
        { status: 400 }
      );
    }

    const mode: QueryMode = body.mode === "diagnosis" ? "diagnosis" : "qa";
    const topK = Math.min(8, Math.max(1, Number(body.topK) || 5));

    const { hits, storage } = await searchSpecChunks({
      query,
      docId: body.docId,
      topK,
    });

    const citations = buildCitations(hits);
    const generated = await generateGroundedResponse(mode, query, hits);
    const topScore = hits[0]?.combinedScore ?? 0;
    const confidence = Number(Math.min(0.99, Math.max(0.15, topScore)).toFixed(2));
    const latencyMs = Math.round(performance.now() - startedAt);

    const payload: QueryResponse = {
      mode,
      engine: generated.engine,
      storage,
      answer: generated.answer,
      diagnosisSteps: generated.diagnosisSteps,
      citations,
      hits,
      confidence,
      latencyMs,
    };

    return NextResponse.json(payload);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to process RAG query.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
