import { NextResponse } from "next/server";
import { loadCustomers, loadRoutingList, readSampleEmail } from "@/lib/data";
import { parseEmailBuffer, parseEmailText } from "@/lib/email-parser";
import { proposeRoutingWithOptionalLlm } from "@/lib/router";
import type { AnalyzeResponse } from "@/lib/types";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const contentType = request.headers.get("content-type") || "";
    let emailBuffer: Buffer | null = null;
    let pasted: string | null = null;
    let sampleId: string | null = null;

    if (contentType.includes("multipart/form-data")) {
      const form = await request.formData();
      const file = form.get("file");
      const sample = form.get("sample_id");
      const text = form.get("text");

      if (typeof sample === "string" && sample.trim()) {
        sampleId = sample.trim();
      } else if (file instanceof File) {
        emailBuffer = Buffer.from(await file.arrayBuffer());
      } else if (typeof text === "string" && text.trim()) {
        pasted = text;
      }
    } else {
      const body = (await request.json()) as {
        sample_id?: string;
        text?: string;
        raw?: string;
      };
      if (body.sample_id) sampleId = body.sample_id;
      else if (body.text || body.raw) pasted = body.text || body.raw || null;
    }

    if (sampleId) {
      emailBuffer = readSampleEmail(sampleId);
    }

    if (!emailBuffer && !pasted) {
      return NextResponse.json(
        {
          error: {
            code: "MISSING_INPUT",
            message: "Upload an .eml file, paste email text, or choose a sample.",
          },
        },
        { status: 400 },
      );
    }

    const email = emailBuffer
      ? await parseEmailBuffer(emailBuffer)
      : await parseEmailText(pasted!);

    const proposal = await proposeRoutingWithOptionalLlm(email);

    const payload: AnalyzeResponse = {
      email,
      proposal,
      categories: loadRoutingList(),
      customers: loadCustomers(),
    };

    return NextResponse.json(payload);
  } catch (err) {
    console.error("analyze_failed", err instanceof Error ? err.message : "unknown");
    return NextResponse.json(
      {
        error: {
          code: "ANALYZE_FAILED",
          message: "Could not analyse the email. Check the file format and try again.",
        },
      },
      { status: 500 },
    );
  }
}
