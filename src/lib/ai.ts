import type {
  CitationRef,
  DiagnosisStep,
  EngineProvider,
  QueryMode,
  RetrievalHit,
} from "./types";
import { tokenize } from "./retrieval";

export function detectEngineProvider(): EngineProvider {
  if (process.env.GEMINI_API_KEY?.trim()) return "gemini";
  if (process.env.OPENAI_API_KEY?.trim()) return "openai";
  if (process.env.GROQ_API_KEY?.trim()) return "groq";
  return "local-hybrid";
}

export function buildCitations(hits: RetrievalHit[]): CitationRef[] {
  return hits.map((hit, idx) => {
    const excerpt =
      hit.chunk.content.length > 260
        ? `${hit.chunk.content.slice(0, 257).trim()}...`
        : hit.chunk.content;

    return {
      id: `C${idx + 1}`,
      chunkId: hit.chunk.id,
      docId: hit.chunk.docId,
      docTitle: hit.chunk.docTitle,
      pageNumber: hit.chunk.pageNumber,
      sectionHeading: hit.chunk.sectionHeading,
      excerpt,
      score: hit.combinedScore,
    };
  });
}

function buildContextPrompt(
  query: string,
  hits: RetrievalHit[],
  citations: CitationRef[]
): string {
  const blocks = hits
    .map((hit, idx) => {
      const cit = citations[idx];
      return `[${cit.id}] Source: "${hit.chunk.docTitle}" | Page ${hit.chunk.pageNumber} | Section: ${hit.chunk.sectionHeading}\n${hit.chunk.content}`;
    })
    .join("\n\n---\n\n");

  return `Question / Symptom: ${query}\n\nRetrieved Technical Manual Excerpts:\n\n${blocks}`;
}

async function callExternalLlm(
  provider: Exclude<EngineProvider, "local-hybrid">,
  systemPrompt: string,
  userPrompt: string
): Promise<string> {
  if (provider === "gemini") {
    const apiKey = process.env.GEMINI_API_KEY!.trim();
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: "user", parts: [{ text: userPrompt }] }],
          generationConfig: { temperature: 0.2 },
        }),
      }
    );
    if (!res.ok) {
      throw new Error(`Gemini API returned ${res.status}`);
    }
    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    if (!text) throw new Error("Empty response from Gemini API");
    return text;
  }

  const isGroq = provider === "groq";
  const url = isGroq
    ? "https://api.groq.com/openai/v1/chat/completions"
    : "https://api.openai.com/v1/chat/completions";
  const apiKey = isGroq
    ? process.env.GROQ_API_KEY!.trim()
    : process.env.OPENAI_API_KEY!.trim();
  const model = isGroq ? "llama-3.3-70b-versatile" : "gpt-4o-mini";

  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
    }),
  });
  if (!res.ok) {
    throw new Error(`${provider} API returned ${res.status}`);
  }
  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const text = data.choices?.[0]?.message?.content?.trim();
  if (!text) throw new Error(`Empty response from ${provider}`);
  return text;
}

function synthesizeLocalQa(
  query: string,
  hits: RetrievalHit[],
  citations: CitationRef[]
): string {
  if (hits.length === 0) {
    return "No matching sections were found in the currently indexed manuals. Try uploading the relevant datasheet or switching the document filter to All Manuals.";
  }

  const queryTokens = new Set(tokenize(query));
  const scoredSentences: Array<{
    sentence: string;
    citId: string;
    docTitle: string;
    pageNumber: number;
    score: number;
  }> = [];

  hits.slice(0, 4).forEach((hit, idx) => {
    const cit = citations[idx];
    const lines = hit.chunk.content
      .split(/\n+|(?<=[.!?])\s+/)
      .map((s) => s.replace(/^#+\s*/, "").trim())
      .filter((s) => s.length > 24);

    for (const line of lines) {
      const lineTokens = tokenize(line);
      let overlap = 0;
      for (const tok of lineTokens) {
        if (queryTokens.has(tok)) overlap += 1;
      }
      const boost = /\d+(?:\.\d+)?\s*(?:v|mv|ma|ua|khz|mhz|us|ms|ohm|kohm|ppm|dbm)/i.test(
        line
      )
        ? 0.6
        : 0;
      const score = hit.combinedScore * 2 + overlap * 0.9 + boost;
      scoredSentences.push({
        sentence: line,
        citId: cit.id,
        docTitle: hit.chunk.docTitle,
        pageNumber: hit.chunk.pageNumber,
        score,
      });
    }
  });

  scoredSentences.sort((a, b) => b.score - a.score);

  const selected: typeof scoredSentences = [];
  const seen = new Set<string>();
  for (const item of scoredSentences) {
    const key = item.sentence.slice(0, 50).toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      selected.push(item);
    }
    if (selected.length >= 5) break;
  }

  if (selected.length === 0) {
    const top = citations[0];
    return `Based on **${top.docTitle}** (p. ${top.pageNumber}) [${top.id}]:\n\n${top.excerpt}`;
  }

  const lead = selected[0];
  const bullets = selected
    .slice(1)
    .map((s) => `- ${s.sentence} **[${s.citId}]**`)
    .join("\n");

  return [
    `${lead.sentence} **[${lead.citId}]**`,
    bullets ? `\n**Key Technical Details & Constraints:**\n${bullets}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

function synthesizeLocalDiagnosis(
  query: string,
  hits: RetrievalHit[],
  citations: CitationRef[]
): { summary: string; steps: DiagnosisStep[] } {
  if (hits.length === 0) {
    return {
      summary:
        "No matching fault documentation was found for this symptom in the selected manual.",
      steps: [],
    };
  }

  const steps: DiagnosisStep[] = hits.slice(0, 4).map((hit, idx) => {
    const cit = citations[idx];
    const cleanLines = hit.chunk.content
      .split(/\n+/)
      .map((l) => l.replace(/^[-*#]+\s*/, "").trim())
      .filter((l) => l.length > 18);

    const rootCause =
      cleanLines.find((l) =>
        /cause|fail|error|timeout|conflict|clip|dip|drop|exceed|corrupt/i.test(l)
      ) ??
      cleanLines[0] ??
      hit.chunk.sectionHeading;

    const readingMatch = hit.chunk.content.match(
      /[^.\n]*(?:\d+(?:\.\d+)?\s*(?:V|mV|mA|uA|kOhm|Ohm|ms|us|Hz|ppm|dBm|seconds?|hours?))[^.\n]*/i
    );

    const remediation =
      cleanLines.find((l) =>
        /always|verify|use|place|add|avoid|configure|implement|reduce|scale|sync|connect/i.test(
          l
        )
      ) ??
      cleanLines[cleanLines.length - 1] ??
      "Follow the specification parameters listed in the cited section.";

    const likelihood: DiagnosisStep["likelihood"] =
      idx === 0 ? "High" : idx === 1 ? "Medium" : "Low";

    return {
      step: idx + 1,
      title: hit.chunk.sectionHeading.replace(/^\d+(?:\.\d+)*\s*/, ""),
      likelihood,
      rootCause,
      checkAction: `Inspect "${hit.chunk.sectionHeading}" conditions in ${hit.chunk.docTitle} (Page ${hit.chunk.pageNumber}).`,
      expectedReading: readingMatch
        ? readingMatch[0].trim()
        : "Verify operating limits match datasheet specification.",
      remediation,
      citations: [cit.id],
    };
  });

  const summary = `Generated a ${steps.length}-step fault isolation checklist for "${query}" grounded across ${new Set(hits.map((h) => h.chunk.docTitle)).size} indexed manual(s). Start with Step 1 (${steps[0].title}) [${steps[0].citations.join(", ")}].`;

  return { summary, steps };
}

export async function generateGroundedResponse(
  mode: QueryMode,
  query: string,
  hits: RetrievalHit[]
): Promise<{
  engine: EngineProvider;
  answer: string;
  diagnosisSteps?: DiagnosisStep[];
}> {
  const citations = buildCitations(hits);
  const provider = detectEngineProvider();

  if (provider !== "local-hybrid" && hits.length > 0) {
    try {
      const userPrompt = buildContextPrompt(query, hits, citations);
      if (mode === "qa") {
        const systemPrompt =
          "You are SpecRAG, a rigorous hardware and software engineering assistant. Answer strictly using ONLY the provided manual excerpts. Cite every technical claim inline using [C1], [C2], etc. Never fabricate pin numbers, voltages, or error codes. If the excerpts do not contain the answer, state what is missing.";
        const answer = await callExternalLlm(provider, systemPrompt, userPrompt);
        return { engine: provider, answer };
      }

      const diagSystemPrompt =
        'You are SpecRAG Fault Diagnosis Engine. Return ONLY valid JSON (no markdown fences) with schema: {"summary": string, "steps": [{"step": number, "title": string, "likelihood": "High"|"Medium"|"Low", "rootCause": string, "checkAction": string, "expectedReading": string, "remediation": string, "citations": ["C1"]}]}. Base every step strictly on the provided excerpts.';
      const rawJson = await callExternalLlm(
        provider,
        diagSystemPrompt,
        userPrompt
      );
      const cleanedJson = rawJson
        .replace(/^```json\s*/i, "")
        .replace(/```$/i, "")
        .trim();
      const parsed = JSON.parse(cleanedJson) as {
        summary?: string;
        steps?: DiagnosisStep[];
      };
      if (parsed.summary && Array.isArray(parsed.steps)) {
        return {
          engine: provider,
          answer: parsed.summary,
          diagnosisSteps: parsed.steps,
        };
      }
    } catch {
      // Graceful degradation to local hybrid synthesis if external API fails or rate-limits
    }
  }

  if (mode === "diagnosis") {
    const localDiag = synthesizeLocalDiagnosis(query, hits, citations);
    return {
      engine: "local-hybrid",
      answer: localDiag.summary,
      diagnosisSteps: localDiag.steps,
    };
  }

  return {
    engine: "local-hybrid",
    answer: synthesizeLocalQa(query, hits, citations),
  };
}
