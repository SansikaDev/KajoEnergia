import { NextResponse } from "next/server";
import { listSampleEmails, readSampleEmail } from "@/lib/data";
import { parseEmailBuffer } from "@/lib/email-parser";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");

  if (!id) {
    return NextResponse.json({ samples: listSampleEmails() });
  }

  try {
    const buffer = readSampleEmail(id);
    const email = await parseEmailBuffer(buffer);
    return NextResponse.json({
      id,
      filename: `${id}.eml`,
      email,
      raw: buffer.toString("utf8"),
    });
  } catch {
    return NextResponse.json({ error: { code: "NOT_FOUND", message: "Sample not found" } }, { status: 404 });
  }
}
