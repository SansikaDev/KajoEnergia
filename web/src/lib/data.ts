import { existsSync, readdirSync, readFileSync } from "fs";
import path from "path";
import type { Customer, RoutingCategory } from "./types";

/**
 * Resolve hackathon data root.
 * - Local monorepo: ../01_reference next to /web
 * - Vercel (Root Directory = web): ./data bundled with the app
 */
function resolveDataRoot(): string {
  const candidates = [
    path.join(process.cwd(), "data"),
    path.join(process.cwd(), ".."),
    path.join(__dirname, "..", "..", "..", "data"),
    path.join(__dirname, "..", "..", "..", ".."),
  ];
  for (const root of candidates) {
    if (existsSync(path.join(root, "01_reference", "routing_list.csv"))) {
      return root;
    }
  }
  return path.join(process.cwd(), "data");
}

const ROOT = resolveDataRoot();

function parseCsv(content: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < content.length; i++) {
    const ch = content[i];
    const next = content[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else if (ch !== "\r") {
      field += ch;
    }
  }

  if (field.length || row.length) {
    row.push(field);
    rows.push(row);
  }

  return rows.filter((r) => r.some((cell) => cell.trim().length > 0));
}

export function loadRoutingList(): RoutingCategory[] {
  const file = path.join(ROOT, "01_reference", "routing_list.csv");
  const rows = parseCsv(readFileSync(file, "utf8"));
  const [, ...data] = rows;
  return data.map(([category_code, category, responsible_team, covers]) => ({
    category_code: category_code as RoutingCategory["category_code"],
    category,
    responsible_team,
    covers,
  }));
}

export function loadCustomers(): Customer[] {
  const file = path.join(ROOT, "01_reference", "customer_list.csv");
  const rows = parseCsv(readFileSync(file, "utf8"));
  const [, ...data] = rows;
  return data.map(([account_no, name, email, city, product]) => ({
    account_no,
    name,
    email,
    city,
    product,
  }));
}

export function loadOutageTemplate(): string {
  const file = path.join(ROOT, "01_reference", "outage_redirect_template.md");
  return readFileSync(file, "utf8");
}

export function loadRoutingRules(): string {
  const file = path.join(ROOT, "01_reference", "routing_rules.md");
  return readFileSync(file, "utf8");
}

export function listSampleEmails(): { id: string; filename: string }[] {
  const dir = path.join(ROOT, "02_support_emails");
  return readdirSync(dir)
    .filter((f) => f.endsWith(".eml"))
    .sort()
    .map((filename) => ({
      id: filename.replace(/\.eml$/, ""),
      filename,
    }));
}

export function readSampleEmail(id: string): Buffer {
  const safe = id.replace(/[^A-Za-z0-9_-]/g, "");
  const file = path.join(ROOT, "02_support_emails", `${safe}.eml`);
  return readFileSync(file);
}
