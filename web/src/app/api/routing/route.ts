import { NextResponse } from "next/server";
import { loadOutageTemplate, loadRoutingList, loadRoutingRules } from "@/lib/data";

export const runtime = "nodejs";

export async function GET() {
  return NextResponse.json({
    categories: loadRoutingList(),
    rules: loadRoutingRules(),
    outage_template: loadOutageTemplate(),
  });
}
