# SpecRAG — Technical Manual & Fault-Diagnosis RAG Assistant

**SpecRAG** is a full-stack Retrieval-Augmented Generation (RAG) engineering workstation built with **Next.js (App Router + TypeScript)**, **Hybrid Search (BM25 + Cosine Vector Similarity)**, and **Page-Level Citation Grounding**.

Upload hardware datasheets, sensor calibration specs, or networking playbooks (`.pdf`, `.md`, `.txt`, `.log`) to ask technical questions with clickable inline citations (`[C1]`, `[C2]`) or switch into **Fault Diagnosis Mode** to generate an interactive, step-by-step troubleshooting checklist.

---

## Architecture

```mermaid
flowchart LR
    A["PDF / MD / TXT Upload"] --> B["Page-Preserving Parser (unpdf)"]
    B --> C["Heading-Aware Overlapping Chunker"]
    C --> D["256-dim Local Embeddings / LLM Embeddings"]
    D --> E[("In-Memory Store / Supabase pgvector")]
    F["User Query or Fault Symptom"] --> G["Hybrid Search: 0.55 Vector + 0.45 BM25"]
    E --> G
    G --> H["Top-K Chunks + Page Citations"]
    H --> I["LLM Adapter (Gemini / OpenAI / Groq / Local Hybrid)"]
    I --> J["Grounded Answer + Diagnostic Checklist + Score Inspector"]
```

---

## Key Features

- **Zero-Config Live Demo + Cloud Upgrade:** Works immediately out of the box with a deterministic **Local Hybrid Engine** (no paid API key required for demos), and automatically upgrades to **Gemini 2.5 Flash**, **OpenAI GPT-4o-mini**, or **Groq Llama 3.3** plus **Supabase `pgvector`** when environment variables are provided.
- **Preloaded Engineering Corpus:** Ships with three domain-grounded manuals (*ESP32-WROOM-32 Hardware & Pinout Spec*, *MQ135 & DHT22 Sensor Calibration Guide*, and *IoT MQTT & Network Troubleshooting Playbook*) so recruiters can test queries immediately.
- **Hybrid Retrieval Transparency:** Right-hand Inspector breaks down **Combined Match %**, **Vector Cosine Score**, **BM25 Lexical Score**, and highlights exact matched technical terms (`GPIO12`, `ADC2`, `MQ135`, `QoS 1`, `-0x2700`).
- **Fault Diagnosis Mode:** Converts hardware/network symptoms into ranked diagnostic checklists with **Root Cause**, **Verification Check**, **Expected Spec Reading**, **Remediation**, and clickable citations.
- **CI & Automated Tests:** Includes Vitest unit/integration tests and GitHub Actions CI (`typecheck`, `lint`, `test`, `build`).

---

## Tech Stack

- **Frontend & API:** Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS, Lucide Icons
- **PDF Ingestion:** `unpdf` (serverless-safe per-page PDF text extraction)
- **Retrieval:** Okapi BM25 + Cosine Vector Similarity (256-dim semantic-hash embeddings locally, `pgvector` schema ready in `supabase/schema.sql`)
- **LLM Providers (Optional):** Google Gemini API, OpenAI API, Groq API
- **Testing & CI:** Vitest, ESLint, GitHub Actions, Docker

---

## Local Setup

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

### Run Verification Suite

```bash
npm run typecheck
npm run lint
npm test
npm run build
```

---

## Deploying to Vercel + GitHub (Free Tier)

1. **Push to GitHub:**
   ```bash
   git add .
   git commit -m "feat: initial SpecRAG application"
   git branch -M main
   git remote add origin https://github.com/<your-username>/specrag.git
   git push -u origin main
   ```
2. **Deploy on Vercel:**
   - Import the `specrag` GitHub repository at [vercel.com/new](https://vercel.com/new).
   - *(Optional)* Add `GEMINI_API_KEY` (free from Google AI Studio) in **Settings → Environment Variables**.
   - *(Optional)* Run `supabase/schema.sql` in a free **Supabase** SQL Editor and add `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`.
   - Click **Deploy**.

---

## Resume Bullet Points (Ready to Copy)

- **SpecRAG — AI Technical Manual & Fault-Diagnosis Assistant** *(Next.js, TypeScript, Hybrid RAG, pgvector, Vitest)*
  - Engineered a full-stack RAG web application using **Next.js App Router** and **TypeScript** for querying hardware datasheets and IoT/networking manuals with **page-level citation grounding**.
  - Implemented a **hybrid retrieval pipeline** combining **Okapi BM25** lexical scoring and **cosine vector similarity** (`pgvector`-ready) with heading-aware overlapping PDF chunking (`unpdf`).
  - Built an interactive **Fault Diagnosis Mode** generating ranked root-cause checklists and a **Retrieval Inspector** exposing vector/BM25 score breakdowns, backed by **Vitest** tests and **GitHub Actions CI**.
