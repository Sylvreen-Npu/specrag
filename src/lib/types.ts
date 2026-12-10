export type QueryMode = "qa" | "diagnosis";

export type EngineProvider =
  | "gemini"
  | "openai"
  | "groq"
  | "local-hybrid";

export interface SpecPage {
  pageNumber: number;
  text: string;
}

export interface SpecDocument {
  id: string;
  title: string;
  filename: string;
  category: string;
  pageCount: number;
  chunkCount: number;
  uploadedAt: string;
  isSample: boolean;
  summary: string;
}

export interface SpecChunk {
  id: string;
  docId: string;
  docTitle: string;
  pageNumber: number;
  chunkIndex: number;
  sectionHeading: string;
  content: string;
  tokenCount: number;
  embedding: number[];
}

export interface RetrievalHit {
  chunk: SpecChunk;
  bm25Score: number;
  vectorScore: number;
  combinedScore: number;
  matchedTerms: string[];
}

export interface CitationRef {
  id: string;
  chunkId: string;
  docId: string;
  docTitle: string;
  pageNumber: number;
  sectionHeading: string;
  excerpt: string;
  score: number;
}

export interface DiagnosisStep {
  step: number;
  title: string;
  likelihood: "High" | "Medium" | "Low";
  rootCause: string;
  checkAction: string;
  expectedReading: string;
  remediation: string;
  citations: string[];
}

export interface QueryResponse {
  mode: QueryMode;
  engine: EngineProvider;
  storage: "supabase-pgvector" | "in-memory";
  answer: string;
  diagnosisSteps?: DiagnosisStep[];
  citations: CitationRef[];
  hits: RetrievalHit[];
  confidence: number;
  latencyMs: number;
}
