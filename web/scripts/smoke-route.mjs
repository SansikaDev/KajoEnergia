import { readdirSync } from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, "../..");
const dir = path.join(root, "02_support_emails");

const base = process.env.BASE_URL || "http://localhost:3000";

const files = readdirSync(dir).filter((f) => f.endsWith(".eml")).sort();

for (const file of files) {
  const id = file.replace(/\.eml$/, "");
  const res = await fetch(`${base}/api/analyze`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ sample_id: id }),
  });
  const data = await res.json();
  if (!res.ok) {
    console.log(id, "ERROR", data);
    continue;
  }
  const p = data.proposal;
  console.log(
    `${id.padEnd(7)} ${String(p.status).padEnd(16)} ${(p.category_code || "-").padEnd(6)} ${(p.responsible_team || p.triage_reason || "").slice(0, 60)}`,
  );
}
