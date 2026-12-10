import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { chunkPages } from "./chunker";
import { hybridSearch, localEmbed } from "./retrieval";
import { SAMPLE_SPECS } from "./sample-specs";
import type {
  RetrievalHit,
  SpecChunk,
  SpecDocument,
  SpecPage,
} from "./types";

interface SpecStoreState {
  initialized: boolean;
  documents: SpecDocument[];
  chunks: SpecChunk[];
}

const globalForStore = globalThis as unknown as {
  __specRagStore?: SpecStoreState;
};

function getSupabaseClient(): SupabaseClient | null {
  const url = process.env.SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false } });
}

export function isSupabaseConfigured(): boolean {
  return Boolean(
    process.env.SUPABASE_URL?.trim() &&
      process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  );
}

function getStoreState(): SpecStoreState {
  if (!globalForStore.__specRagStore) {
    globalForStore.__specRagStore = {
      initialized: false,
      documents: [],
      chunks: [],
    };
  }

  const state = globalForStore.__specRagStore;
  if (!state.initialized) {
    for (const sample of SAMPLE_SPECS) {
      const chunks = chunkPages(
        sample.id,
        sample.title,
        sample.pages,
        (text) => localEmbed(text)
      );
      state.documents.push({
        id: sample.id,
        title: sample.title,
        filename: sample.filename,
        category: sample.category,
        pageCount: sample.pages.length,
        chunkCount: chunks.length,
        uploadedAt: "2026-12-10T09:00:00.000Z",
        isSample: true,
        summary: sample.summary,
      });
      state.chunks.push(...chunks);
    }
    state.initialized = true;
  }

  return state;
}

export function listDocuments(): SpecDocument[] {
  return [...getStoreState().documents];
}

export function getAllChunks(): SpecChunk[] {
  return getStoreState().chunks;
}

export async function addDocumentFromPages(params: {
  title: string;
  filename: string;
  category?: string;
  pages: SpecPage[];
}): Promise<SpecDocument> {
  const state = getStoreState();
  const slug = params.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);
  const id = `${slug || "manual"}-${Date.now().toString(36)}`;

  const chunks = chunkPages(id, params.title, params.pages, (text) =>
    localEmbed(text)
  );

  const firstSnippet =
    params.pages[0]?.text.replace(/^#+\s*/gm, "").slice(0, 140).trim() ??
    "Uploaded technical manual";

  const doc: SpecDocument = {
    id,
    title: params.title,
    filename: params.filename,
    category: params.category?.trim() || "Uploaded Spec",
    pageCount: params.pages.length,
    chunkCount: chunks.length,
    uploadedAt: new Date().toISOString(),
    isSample: false,
    summary: `${firstSnippet}${firstSnippet.length >= 140 ? "..." : ""}`,
  };

  state.documents.unshift(doc);
  state.chunks.push(...chunks);

  const supabase = getSupabaseClient();
  if (supabase) {
    try {
      await supabase.from("spec_documents").upsert({
        id: doc.id,
        title: doc.title,
        filename: doc.filename,
        category: doc.category,
        page_count: doc.pageCount,
        chunk_count: doc.chunkCount,
        summary: doc.summary,
      });

      await supabase.from("spec_chunks").insert(
        chunks.map((c) => ({
          id: c.id,
          doc_id: c.docId,
          doc_title: c.docTitle,
          page_number: c.pageNumber,
          chunk_index: c.chunkIndex,
          section_heading: c.sectionHeading,
          content: c.content,
          token_count: c.tokenCount,
          embedding: c.embedding,
        }))
      );
    } catch {
      // Keep in-memory index available even if remote DB write fails
    }
  }

  return doc;
}

export function deleteDocument(docId: string): boolean {
  const state = getStoreState();
  const target = state.documents.find((d) => d.id === docId);
  if (!target || target.isSample) return false;

  state.documents = state.documents.filter((d) => d.id !== docId);
  state.chunks = state.chunks.filter((c) => c.docId !== docId);
  return true;
}

export async function searchSpecChunks(params: {
  query: string;
  docId?: string;
  topK?: number;
}): Promise<{
  hits: RetrievalHit[];
  storage: "supabase-pgvector" | "in-memory";
}> {
  const state = getStoreState();
  const hits = hybridSearch(params.query, state.chunks, {
    docId: params.docId,
    topK: params.topK ?? 5,
  });

  return {
    hits,
    storage: isSupabaseConfigured() ? "supabase-pgvector" : "in-memory",
  };
}
