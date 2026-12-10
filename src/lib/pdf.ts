import type { SpecPage } from "./types";
import { normalizeText } from "./chunker";

export async function parseDocumentToPages(
  filename: string,
  buffer: Buffer
): Promise<SpecPage[]> {
  const lower = filename.toLowerCase();

  if (lower.endsWith(".pdf")) {
    const { extractText } = await import("unpdf");
    const uint8 = new Uint8Array(buffer);
    const result = await extractText(uint8, { mergePages: false });

    const rawPages: string[] = Array.isArray(result.text)
      ? result.text
      : [String(result.text ?? "")];

    const pages: SpecPage[] = [];
    rawPages.forEach((pageText, idx) => {
      const cleaned = normalizeText(pageText);
      if (cleaned.length > 0) {
        pages.push({
          pageNumber: idx + 1,
          text: cleaned,
        });
      }
    });

    if (pages.length === 0) {
      throw new Error(
        "No extractable text found in this PDF. Scanned image-only PDFs require OCR before indexing."
      );
    }
    return pages;
  }

  // Plain text, Markdown, or log files
  const rawText = normalizeText(buffer.toString("utf-8"));
  if (!rawText) {
    throw new Error("Uploaded file is empty.");
  }

  // Split by form feed or explicit page break markers if present
  if (rawText.includes("\f") || /\n---\s*page\s*\d*\s*---\n/i.test(rawText)) {
    const parts = rawText
      .split(/\f|\n---\s*page\s*\d*\s*---\n/i)
      .map((p) => p.trim())
      .filter(Boolean);
    return parts.map((text, idx) => ({ pageNumber: idx + 1, text }));
  }

  // Otherwise partition into ~300-word logical pages for clear citations
  const paragraphs = rawText.split(/\n\n+/);
  const pages: SpecPage[] = [];
  let acc: string[] = [];
  let accWords = 0;

  for (const para of paragraphs) {
    const words = para.split(/\s+/).filter(Boolean).length;
    if (acc.length > 0 && accWords + words > 300) {
      pages.push({ pageNumber: pages.length + 1, text: acc.join("\n\n") });
      acc = [para];
      accWords = words;
    } else {
      acc.push(para);
      accWords += words;
    }
  }
  if (acc.length > 0) {
    pages.push({ pageNumber: pages.length + 1, text: acc.join("\n\n") });
  }

  return pages;
}
