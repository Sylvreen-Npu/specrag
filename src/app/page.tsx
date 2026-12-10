import { SpecRagWorkspace } from "@/components/SpecRagWorkspace";
import { detectEngineProvider } from "@/lib/ai";
import { isSupabaseConfigured, listDocuments } from "@/lib/store";

export const dynamic = "force-dynamic";

export default function HomePage() {
  const initialDocs = listDocuments();
  const initialEngine = detectEngineProvider();
  const initialStorage = isSupabaseConfigured()
    ? "supabase-pgvector"
    : "in-memory";

  return (
    <SpecRagWorkspace
      initialDocs={initialDocs}
      initialEngine={initialEngine}
      initialStorage={initialStorage}
    />
  );
}
