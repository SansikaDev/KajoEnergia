import { createHash, randomUUID } from "crypto";
import type {
  CategoryCode,
  ConfirmCaseRequest,
  CrmCase,
  RoutingCategory,
} from "./types";
import { loadCustomers, loadRoutingList } from "./data";
import { validateConfirmRequest } from "./confirm-policy";

const globalStore = globalThis as typeof globalThis & {
  __kajoCrmCases?: CrmCase[];
  __kajoCrmKeys?: Set<string>;
};

function store(): CrmCase[] {
  if (!globalStore.__kajoCrmCases) globalStore.__kajoCrmCases = [];
  return globalStore.__kajoCrmCases;
}

function keys(): Set<string> {
  if (!globalStore.__kajoCrmKeys) globalStore.__kajoCrmKeys = new Set();
  return globalStore.__kajoCrmKeys;
}

function nextCaseId(): string {
  const n = store().length + 1;
  return `CRM-${String(n).padStart(5, "0")}`;
}

function defaultIdempotencyKey(input: ConfirmCaseRequest): string {
  const basis = [
    input.email.messageId || "",
    input.email.from,
    input.email.subject,
    input.summary.trim(),
    input.status,
    input.category_code || "",
    input.customer_account_no || "",
  ].join("|");
  return createHash("sha256").update(basis).digest("hex").slice(0, 24);
}

export function listCases(): CrmCase[] {
  return [...store()].sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export function findCaseByIdempotencyKey(key: string): CrmCase | undefined {
  return store().find((c) => c.idempotency_key === key);
}

export type CreateCaseResult =
  | { ok: true; case: CrmCase; duplicate: boolean }
  | { ok: false; code: string; message: string };

/**
 * Step 12 - save exactly one CRM case after coordinator confirm (step 11).
 * Enforces: assigned → team from routing list | needs_triage | outage_redirect.
 */
export function createCase(input: ConfirmCaseRequest): CreateCaseResult {
  const validation = validateConfirmRequest(input);
  if (!validation.ok) {
    return { ok: false, code: validation.code, message: validation.message };
  }

  const normalized = validation.normalized;
  const idem =
    normalized.idempotency_key?.trim() || defaultIdempotencyKey(normalized);

  const existing = findCaseByIdempotencyKey(idem);
  if (existing) {
    return { ok: true, case: existing, duplicate: true };
  }
  if (keys().has(idem)) {
    const again = findCaseByIdempotencyKey(idem);
    if (again) return { ok: true, case: again, duplicate: true };
  }

  const customers = loadCustomers();
  const categories = loadRoutingList();
  const customer = normalized.customer_account_no
    ? customers.find((c) => c.account_no === normalized.customer_account_no) ?? null
    : null;

  let category: string | null = null;
  let team: string | null = null;
  let categoryCode: CategoryCode | null = normalized.category_code;

  if (normalized.status === "needs_triage") {
    categoryCode = null;
    category = null;
    team = "Needs triage";
  } else if (normalized.status === "outage_redirect") {
    categoryCode = "OUTAGE";
    const row = categories.find((c) => c.category_code === "OUTAGE");
    category = row?.category ?? "Outages – redirect to grid company";
    team = null;
  } else if (categoryCode) {
    const row: RoutingCategory | undefined = categories.find(
      (c) => c.category_code === categoryCode,
    );
    category = row?.category ?? categoryCode;
    team = row?.responsible_team ?? null;
  }

  const ai = normalized.ai_proposal;
  const crmCase: CrmCase = {
    case_id: `${nextCaseId()}-${randomUUID().slice(0, 4)}`,
    created_at: new Date().toISOString(),
    customer_account_no: customer?.account_no ?? normalized.customer_account_no,
    customer_name: customer?.name ?? null,
    summary: normalized.summary.trim(),
    category_code: categoryCode,
    category,
    responsible_team: team,
    status: normalized.status,
    triage_reason: normalized.triage_reason,
    email_from: normalized.email.from,
    email_subject: normalized.email.subject,
    email_date: normalized.email.date,
    coordinator_notes: normalized.coordinator_notes?.trim() || "",
    coordinator_confirmed: true,
    ai_proposal: ai
      ? {
          summary: ai.summary,
          category_code: ai.category_code,
          status: ai.status,
          responsible_team: ai.responsible_team,
        }
      : null,
    coordinator_corrections: normalized.coordinator_corrections ?? [],
    idempotency_key: idem,
  };

  keys().add(idem);
  store().unshift(crmCase);
  return { ok: true, case: crmCase, duplicate: false };
}
