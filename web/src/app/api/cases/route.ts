import { NextResponse } from "next/server";
import { createCase, listCases } from "@/lib/crm";
import type { ConfirmCaseRequest } from "@/lib/types";

export const runtime = "nodejs";

export async function GET() {
  return NextResponse.json({ cases: listCases() });
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as ConfirmCaseRequest;
    const result = createCase(body);

    if (!result.ok) {
      return NextResponse.json(
        { error: { code: result.code, message: result.message } },
        { status: 400 },
      );
    }

    return NextResponse.json(
      {
        case: result.case,
        duplicate: result.duplicate,
        message: result.duplicate
          ? "Same confirmation already saved - returning the existing CRM case (one case only)."
          : "CRM case saved after coordinator confirm.",
      },
      { status: result.duplicate ? 200 : 201 },
    );
  } catch (err) {
    console.error("case_create_failed", err instanceof Error ? err.message : "unknown");
    return NextResponse.json(
      {
        error: {
          code: "CASE_CREATE_FAILED",
          message: "Could not save the CRM case.",
        },
      },
      { status: 500 },
    );
  }
}
