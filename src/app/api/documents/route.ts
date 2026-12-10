import { NextRequest, NextResponse } from "next/server";
import { parseDocumentToPages } from "@/lib/pdf";
import { addDocumentFromPages, listDocuments } from "@/lib/store";

const MAX_FILE_BYTES = 10 * 1024 * 1024;
const ALLOWED_EXTENSIONS = [".pdf", ".txt", ".md", ".log"];

export async function GET() {
  return NextResponse.json({
    documents: listDocuments(),
  });
}

export async function POST(req: NextRequest) {
  try {
    const contentType = req.headers.get("content-type") ?? "";

    // Support raw text/markdown JSON upload as well as multipart PDF/text upload
    if (contentType.includes("application/json")) {
      const body = (await req.json()) as {
        title?: string;
        content?: string;
        category?: string;
      };
      const title = body.title?.trim();
      const content = body.content?.trim();

      if (!title || !content) {
        return NextResponse.json(
          { error: "Both title and content are required." },
          { status: 400 }
        );
      }

      const pages = await parseDocumentToPages(
        `${title}.md`,
        Buffer.from(content, "utf-8")
      );
      const doc = await addDocumentFromPages({
        title,
        filename: `${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.md`,
        category: body.category,
        pages,
      });

      return NextResponse.json({ document: doc }, { status: 201 });
    }

    const formData = await req.formData();
    const file = formData.get("file");
    const customTitle = formData.get("title");
    const category = formData.get("category");

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "Missing file field in multipart form data." },
        { status: 400 }
      );
    }

    const lowerName = file.name.toLowerCase();
    const hasAllowedExt = ALLOWED_EXTENSIONS.some((ext) =>
      lowerName.endsWith(ext)
    );
    if (!hasAllowedExt) {
      return NextResponse.json(
        {
          error: `Unsupported file type. Allowed formats: ${ALLOWED_EXTENSIONS.join(", ")}`,
        },
        { status: 400 }
      );
    }

    if (file.size > MAX_FILE_BYTES) {
      return NextResponse.json(
        { error: "File exceeds 10 MB upload limit." },
        { status: 413 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const pages = await parseDocumentToPages(file.name, buffer);

    const derivedTitle =
      typeof customTitle === "string" && customTitle.trim()
        ? customTitle.trim()
        : file.name.replace(/\.[^.]+$/, "");

    const doc = await addDocumentFromPages({
      title: derivedTitle,
      filename: file.name,
      category: typeof category === "string" ? category : undefined,
      pages,
    });

    return NextResponse.json({ document: doc }, { status: 201 });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to index document.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
