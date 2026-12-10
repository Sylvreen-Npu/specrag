import { NextResponse } from "next/server";
import { detectEngineProvider } from "@/lib/ai";
import { isSupabaseConfigured, listDocuments } from "@/lib/store";

export async function GET() {
  const docs = listDocuments();
  return NextResponse.json({
    status: "ok",
    engine: detectEngineProvider(),
    storage: isSupabaseConfigured() ? "supabase-pgvector" : "in-memory",
    documentCount: docs.length,
    totalChunks: docs.reduce((sum, d) => sum + d.chunkCount, 0),
    timestamp: new Date().toISOString(),
  });
}
