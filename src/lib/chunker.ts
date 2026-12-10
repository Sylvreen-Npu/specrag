import type { SpecChunk, SpecPage } from "./types";

export interface ChunkOptions {
  maxWords?: number;
  overlapWords?: number;
}

const DEFAULT_MAX_WORDS = 160;
const DEFAULT_OVERLAP_WORDS = 32;

const HEADING_PATTERNS = [
  /^#{1,4}\s+(.+)$/,
  /^(\d+(?:\.\d+)*)\s+([A-Z][^\n]{2,70})$/,
  /^([A-Z][A-Z0-9\s\-/&]{4,55})$/,
];

export function detectSectionHeading(line: string): string | null {
  const trimmed = line.trim();
  if (!trimmed || trimmed.length > 85) return null;

  for (const pattern of HEADING_PATTERNS) {
    const match = trimmed.match(pattern);
    if (match) {
      return trimmed.replace(/^#{1,4}\s+/, "").trim();
    }
  }
  return null;
}

export function normalizeText(raw: string): string {
  return raw
    .replace(/\r\n/g, "\n")
    .replace(/\u0000/g, "")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

interface ParagraphBlock {
  heading: string;
  text: string;
}

function splitIntoHeadingBlocks(
  pageText: string,
  initialHeading: string
): ParagraphBlock[] {
  const lines = normalizeText(pageText).split("\n");
  const blocks: ParagraphBlock[] = [];
  let currentHeading = initialHeading;
  let buffer: string[] = [];

  const flush = () => {
    const joined = buffer.join("\n").trim();
    if (joined.length > 0) {
      blocks.push({ heading: currentHeading, text: joined });
    }
    buffer = [];
  };

  for (const line of lines) {
    const detected = detectSectionHeading(line);
    if (detected) {
      flush();
      currentHeading = detected;
      buffer.push(line.trim());
    } else if (line.trim() === "") {
      flush();
    } else {
      buffer.push(line.trim());
    }
  }
  flush();

  return blocks;
}

function splitWordsWithOverlap(
  text: string,
  maxWords: number,
  overlapWords: number
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length <= maxWords) {
    return words.length > 0 ? [words.join(" ")] : [];
  }

  const slices: string[] = [];
  const step = Math.max(1, maxWords - overlapWords);
  for (let start = 0; start < words.length; start += step) {
    const slice = words.slice(start, start + maxWords).join(" ");
    slices.push(slice);
    if (start + maxWords >= words.length) break;
  }
  return slices;
}

export function chunkPages(
  docId: string,
  docTitle: string,
  pages: SpecPage[],
  embedFn: (text: string) => number[],
  options: ChunkOptions = {}
): SpecChunk[] {
  const maxWords = options.maxWords ?? DEFAULT_MAX_WORDS;
  const overlapWords = options.overlapWords ?? DEFAULT_OVERLAP_WORDS;
  const chunks: SpecChunk[] = [];
  let chunkIndex = 0;
  let activeHeading = "General Specification";

  for (const page of pages) {
    const blocks = splitIntoHeadingBlocks(page.text, activeHeading);
    if (blocks.length === 0) continue;

    let accText = "";
    let accHeading = blocks[0].heading;

    const pushChunk = (heading: string, content: string) => {
      const cleaned = content.trim();
      if (cleaned.length < 20) return;
      const pieces = splitWordsWithOverlap(cleaned, maxWords, overlapWords);
      for (const piece of pieces) {
        const wordCount = piece.split(/\s+/).filter(Boolean).length;
        chunks.push({
          id: `${docId}-c${chunkIndex}`,
          docId,
          docTitle,
          pageNumber: page.pageNumber,
          chunkIndex,
          sectionHeading: heading,
          content: piece,
          tokenCount: wordCount,
          embedding: embedFn(piece),
        });
        chunkIndex += 1;
      }
    };

    for (const block of blocks) {
      activeHeading = block.heading;
      const combinedWords = `${accText} ${block.text}`
        .trim()
        .split(/\s+/)
        .filter(Boolean).length;

      if (accText && (block.heading !== accHeading || combinedWords > maxWords)) {
        pushChunk(accHeading, accText);
        accText = block.text;
        accHeading = block.heading;
      } else {
        accText = accText ? `${accText}\n${block.text}` : block.text;
        accHeading = block.heading;
      }
    }

    if (accText.trim()) {
      pushChunk(accHeading, accText);
    }
  }

  return chunks;
}
