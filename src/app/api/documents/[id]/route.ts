import { NextRequest, NextResponse } from "next/server";
import { deleteDocument } from "@/lib/store";

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const removed = deleteDocument(id);

  if (!removed) {
    return NextResponse.json(
      { error: "Document not found or built-in sample manuals cannot be deleted." },
      { status: 404 }
    );
  }

  return NextResponse.json({ deleted: id });
}
