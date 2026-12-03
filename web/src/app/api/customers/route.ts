import { NextResponse } from "next/server";
import { loadCustomers } from "@/lib/data";

export const runtime = "nodejs";

export async function GET() {
  return NextResponse.json({ customers: loadCustomers() });
}
