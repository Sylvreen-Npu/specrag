import type { RetrievalHit, SpecChunk } from "./types";

const STOP_WORDS = new Set([
  "a",
  "an",
  "and",
  "are",
  "as",
  "at",
  "be",
  "by",
  "for",
  "from",
  "has",
  "have",
  "how",
  "in",
  "is",
  "it",
  "its",
  "of",
  "on",
  "or",
  "that",
  "the",
  "this",
  "to",
  "was",
  "what",
  "when",
  "where",
  "which",
  "why",
  "with",
]);

export const LOCAL_EMBEDDING_DIM = 256;

export function tokenize(text: string): string[] {
  const matches = text
    .toLowerCase()
    .match(/[a-z0-9]+(?:[._-][a-z0-9]+)*/g);
  if (!matches) return [];
  return matches.filter((t) => t.length > 1 && !STOP_WORDS.has(t));
}

function fnv1aHash(str: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < str.length; i += 1) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/**
 * Deterministic 256-dim semantic-hash embedding combining word unigrams,
 * word bigrams, and character 3-grams. Enables zero-config cosine retrieval
 * when external embedding APIs are not configured.
 */
export function localEmbed(
  text: string,
  dim: number = LOCAL_EMBEDDING_DIM
): number[] {
  const vec = new Float64Array(dim);
  const tokens = tokenize(text);

  const addFeature = (feature: string, weight: number) => {
    const h = fnv1aHash(feature);
    const idx = h % dim;
    const sign = (h & 1) === 0 ? 1 : -1;
    vec[idx] += sign * weight;
  };

  for (let i = 0; i < tokens.length; i += 1) {
    const tok = tokens[i];
    addFeature(`w:${tok}`, 1.8);

    if (i + 1 < tokens.length) {
      addFeature(`b:${tok}_${tokens[i + 1]}`, 1.2);
    }

    if (tok.length >= 3) {
      for (let c = 0; c <= tok.length - 3; c += 1) {
        addFeature(`c3:${tok.slice(c, c + 3)}`, 0.45);
      }
    }
  }

  let normSq = 0;
  for (let i = 0; i < dim; i += 1) {
    normSq += vec[i] * vec[i];
  }
  const norm = Math.sqrt(normSq) || 1;
  const out = new Array<number>(dim);
  for (let i = 0; i < dim; i += 1) {
    out[i] = Number((vec[i] / norm).toFixed(6));
  }
  return out;
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length === 0 || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i += 1) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  if (!denom) return 0;
  return Math.max(0, Math.min(1, dot / denom));
}

export function computeBm25Scores(
  queryTokens: string[],
  chunks: SpecChunk[]
): number[] {
  if (chunks.length === 0 || queryTokens.length === 0) {
    return chunks.map(() => 0);
  }

  const k1 = 1.5;
  const b = 0.75;
  const tokenizedDocs = chunks.map((c) => tokenize(`${c.sectionHeading} ${c.content}`));
  const avgLen =
    tokenizedDocs.reduce((acc, doc) => acc + doc.length, 0) / chunks.length || 1;

  const uniqueQuery = Array.from(new Set(queryTokens));
  const docFreq = new Map<string, number>();
  for (const term of uniqueQuery) {
    let df = 0;
    for (const doc of tokenizedDocs) {
      if (doc.includes(term)) df += 1;
    }
    docFreq.set(term, df);
  }

  return tokenizedDocs.map((doc) => {
    const tfMap = new Map<string, number>();
    for (const tok of doc) {
      tfMap.set(tok, (tfMap.get(tok) ?? 0) + 1);
    }

    let score = 0;
    for (const term of uniqueQuery) {
      const tf = tfMap.get(term) ?? 0;
      if (tf === 0) continue;
      const df = docFreq.get(term) ?? 0;
      const idf = Math.log(1 + (chunks.length - df + 0.5) / (df + 0.5));
      const num = tf * (k1 + 1);
      const den = tf + k1 * (1 - b + b * (doc.length / avgLen));
      score += idf * (num / den);
    }
    return score;
  });
}

export interface HybridSearchOptions {
  docId?: string;
  topK?: number;
  queryEmbedding?: number[];
}

export function hybridSearch(
  query: string,
  chunks: SpecChunk[],
  options: HybridSearchOptions = {}
): RetrievalHit[] {
  const topK = options.topK ?? 5;
  const candidates =
    options.docId && options.docId !== "all"
      ? chunks.filter((c) => c.docId === options.docId)
      : chunks;

  if (candidates.length === 0) return [];

  const queryTokens = tokenize(query);
  const queryVec =
    options.queryEmbedding &&
    options.queryEmbedding.length === candidates[0].embedding.length
      ? options.queryEmbedding
      : localEmbed(query);

  const rawBm25 = computeBm25Scores(queryTokens, candidates);
  const maxBm25 = Math.max(...rawBm25, 0.0001);

  const hits: RetrievalHit[] = candidates.map((chunk, idx) => {
    const bm25Norm = rawBm25[idx] > 0 ? rawBm25[idx] / maxBm25 : 0;
    const vecScore =
      chunk.embedding.length === queryVec.length
        ? cosineSimilarity(queryVec, chunk.embedding)
        : 0;

    const lowerContent = `${chunk.sectionHeading} ${chunk.content}`.toLowerCase();
    const matchedTerms = Array.from(
      new Set(queryTokens.filter((t) => lowerContent.includes(t)))
    );

    const exactBoost =
      queryTokens.length > 0 ? (matchedTerms.length / queryTokens.length) * 0.12 : 0;
    const combinedScore = Math.min(
      1,
      0.55 * vecScore + 0.45 * bm25Norm + exactBoost
    );

    return {
      chunk,
      bm25Score: Number(bm25Norm.toFixed(4)),
      vectorScore: Number(vecScore.toFixed(4)),
      combinedScore: Number(combinedScore.toFixed(4)),
      matchedTerms,
    };
  });

  return hits
    .sort((a, b) => b.combinedScore - a.combinedScore)
    .slice(0, topK);
}
