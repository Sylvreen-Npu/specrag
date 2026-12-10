import { describe, expect, it } from "vitest";
import { chunkPages, detectSectionHeading } from "@/lib/chunker";
import { buildCitations, generateGroundedResponse } from "@/lib/ai";
import { cosineSimilarity, hybridSearch, localEmbed } from "@/lib/retrieval";
import {
  addDocumentFromPages,
  deleteDocument,
  listDocuments,
  searchSpecChunks,
} from "@/lib/store";

describe("SpecRAG Chunker", () => {
  it("detects markdown and numbered engineering headings", () => {
    expect(detectSectionHeading("## 1.2 Brownout Protection")).toBe(
      "1.2 Brownout Protection"
    );
    expect(detectSectionHeading("3.1 Deep Sleep & Wakeup")).toBe(
      "3.1 Deep Sleep & Wakeup"
    );
    expect(detectSectionHeading("CRITICAL HARDWARE NOTES")).toBe(
      "CRITICAL HARDWARE NOTES"
    );
  });

  it("preserves exact page numbers and headings across chunks", () => {
    const chunks = chunkPages(
      "test-doc",
      "Test Spec",
      [
        {
          pageNumber: 1,
          text: "# 1. Power Rail\nOperating voltage is 3.3V nominal with 500 mA peak current.",
        },
        {
          pageNumber: 2,
          text: "# 2. ADC2 Conflict\nADC2 pins cannot be used when Wi-Fi radio is active.",
        },
      ],
      (t) => localEmbed(t)
    );

    expect(chunks.length).toBe(2);
    expect(chunks[0].pageNumber).toBe(1);
    expect(chunks[0].sectionHeading).toContain("Power Rail");
    expect(chunks[1].pageNumber).toBe(2);
    expect(chunks[1].sectionHeading).toContain("ADC2 Conflict");
  });
});

describe("Hybrid Retrieval Engine", () => {
  it("produces normalized embeddings with higher similarity for related specs", () => {
    const q = localEmbed("ESP32 ADC2 Wi-Fi analogRead timeout");
    const relevant = localEmbed(
      "ADC2 is shared with the Wi-Fi driver and analogRead returns ESP_ERR_TIMEOUT"
    );
    const unrelated = localEmbed(
      "MQTT TLS certificate X509 port 8883 SNTP clock sync"
    );

    expect(cosineSimilarity(q, relevant)).toBeGreaterThan(
      cosineSimilarity(q, unrelated)
    );
  });

  it("ranks the ESP32 ADC2 manual chunk first for Wi-Fi analogRead query", async () => {
    const { hits } = await searchSpecChunks({
      query: "analogRead fails on GPIO4 while Wi-Fi is active",
      topK: 3,
    });

    expect(hits.length).toBe(3);
    expect(hits[0].chunk.docId).toBe("esp32-wroom-32-spec");
    expect(hits[0].chunk.pageNumber).toBe(3);
    expect(hits[0].combinedScore).toBeGreaterThan(0.3);
  });

  it("supports scoping search to a specific document", () => {
    const chunks = chunkPages(
      "doc-a",
      "Manual A",
      [{ pageNumber: 1, text: "# 1. UART\nBaud rate 115200 bps default." }],
      (t) => localEmbed(t)
    ).concat(
      chunkPages(
        "doc-b",
        "Manual B",
        [{ pageNumber: 1, text: "# 1. SPI\nSPI flash uses GPIO6 to GPIO11." }],
        (t) => localEmbed(t)
      )
    );

    const hits = hybridSearch("SPI flash GPIO6", chunks, { docId: "doc-a" });
    expect(hits.every((h) => h.chunk.docId === "doc-a")).toBe(true);
  });
});

describe("Grounded Q&A, Fault Diagnosis & Store Lifecycle", () => {
  it("generates inline citations in Q&A mode", async () => {
    const { hits } = await searchSpecChunks({
      query: "How to calibrate MQ135 R0 in clean air",
      topK: 3,
    });
    const citations = buildCitations(hits);
    const result = await generateGroundedResponse(
      "qa",
      "How to calibrate MQ135 R0 in clean air",
      hits
    );

    expect(citations[0].id).toBe("C1");
    expect(result.answer).toContain("[C1]");
  });

  it("generates structured diagnostic checklist steps in diagnosis mode", async () => {
    const { hits } = await searchSpecChunks({
      query: "Brownout detector was triggered when Wi-Fi connects",
      topK: 3,
    });
    const result = await generateGroundedResponse(
      "diagnosis",
      "Brownout detector was triggered when Wi-Fi connects",
      hits
    );

    expect(result.diagnosisSteps).toBeDefined();
    expect(result.diagnosisSteps!.length).toBeGreaterThan(0);
    expect(result.diagnosisSteps![0].likelihood).toBe("High");
    expect(result.diagnosisSteps![0].citations).toContain("C1");
  });

  it("indexes and deletes custom documents without touching built-in samples", async () => {
    const beforeCount = listDocuments().length;
    const created = await addDocumentFromPages({
      title: "Custom I2C Sensor Spec",
      filename: "i2c-spec.md",
      pages: [
        {
          pageNumber: 1,
          text: "# 1. I2C Pullups\nUse 4.7 kOhm pull-up resistors on SDA and SCL lines at 3.3V.",
        },
      ],
    });

    expect(listDocuments().length).toBe(beforeCount + 1);

    const { hits } = await searchSpecChunks({
      query: "SDA SCL pull-up resistor value",
      docId: created.id,
      topK: 2,
    });
    expect(hits[0].chunk.docId).toBe(created.id);

    expect(deleteDocument(created.id)).toBe(true);
    expect(deleteDocument("esp32-wroom-32-spec")).toBe(false);
    expect(listDocuments().length).toBe(beforeCount);
  });
});
