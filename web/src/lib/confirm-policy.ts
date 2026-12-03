/**
 * UC10 steps 11–12: coordinator corrects summary/team, then confirms.
 * One CRM case only - assigned to a routing-list team, Needs triage, or outage redirect.
 * AI never writes the CRM by itself; server re-validates every confirm.
 */

import { loadRoutingList } from "./data";
import type {
  CaseStatus,
  CategoryCode,
  ConfirmCaseRequest,
  RoutingProposal,
} from "./types";

export type ConfirmValidation =
  | { ok: true; normalized: ConfirmCaseRequest; crm_outcome: string }
  | { ok: false; code: string; message: string };

const ASSIGNABLE: CategoryCode[] = [
  "BILL",
  "CONT",
  "METER",
  "APP",
  "EV",
  "SOLAR",
  "PRIV",
  "COMP",
];

export function validateConfirmRequest(
  input: ConfirmCaseRequest,
): ConfirmValidation {
  if (!input?.email?.body && !input?.email?.subject) {
    return {
      ok: false,
      code: "MISSING_EMAIL",
      message: "Email payload is required before saving a CRM case.",
    };
  }

  const summary = (input.summary || "").trim();
  if (summary.length < 12) {
    return {
      ok: false,
      code: "SUMMARY_TOO_SHORT",
      message: "Coordinator must provide a summary (min. 12 characters) before confirm.",
    };
  }

  if (!input.coordinator_confirmed) {
    return {
      ok: false,
      code: "CONFIRMATION_REQUIRED",
      message:
        "Coordinator confirmation is required (step 11). AI proposals are never auto-saved to the CRM.",
    };
  }

  const status = input.status as CaseStatus;
  if (!["assigned", "needs_triage", "outage_redirect"].includes(status)) {
    return {
      ok: false,
      code: "INVALID_STATUS",
      message: 'Status must be "assigned", "needs_triage", or "outage_redirect".',
    };
  }

  const categories = loadRoutingList();

  if (status === "assigned") {
    const code = input.category_code;
    if (!code || !ASSIGNABLE.includes(code)) {
      return {
        ok: false,
        code: "TEAM_REQUIRED",
        message:
          'Assigned cases need a category from the routing list (not OUTAGE). That sets the responsible team.',
      };
    }
    const row = categories.find((c) => c.category_code === code);
    if (!row?.responsible_team || row.responsible_team.includes("no internal team")) {
      return {
        ok: false,
        code: "NO_TEAM_FOR_CATEGORY",
        message: `Category ${code} has no assignable internal team. Use Needs triage or Outage redirect.`,
      };
    }

    return {
      ok: true,
      crm_outcome: `assigned → ${row.responsible_team}`,
      normalized: {
        ...input,
        summary,
        category_code: code,
        status: "assigned",
        triage_reason: null,
      },
    };
  }

  if (status === "needs_triage") {
    const reason = (input.triage_reason || "").trim() || "Marked Needs triage by coordinator.";
    return {
      ok: true,
      crm_outcome: 'marked "Needs triage"',
      normalized: {
        ...input,
        summary,
        category_code: null,
        status: "needs_triage",
        triage_reason: reason,
      },
    };
  }

  // outage_redirect - one case, no internal team (rule 6)
  return {
    ok: true,
    crm_outcome: "outage redirect (no internal team)",
    normalized: {
      ...input,
      summary,
      category_code: "OUTAGE",
      status: "outage_redirect",
      triage_reason: null,
    },
  };
}

/** What the coordinator changed vs the AI proposal (audit for HITL). */
export function diffAgainstProposal(
  proposal: RoutingProposal,
  draft: {
    summary: string;
    status: CaseStatus;
    category_code: CategoryCode | "" | null;
    customer_account_no: string;
  },
): string[] {
  const changes: string[] = [];
  if (draft.summary.trim() !== proposal.summary.trim()) {
    changes.push("summary edited by coordinator");
  }
  if (draft.status !== proposal.status) {
    changes.push(`status ${proposal.status} → ${draft.status}`);
  }
  const draftCat = draft.category_code || null;
  if (draftCat !== proposal.category_code) {
    changes.push(
      `category ${(proposal.category_code ?? "none")} → ${(draftCat ?? "none")}`,
    );
  }
  const proposedCustomer = proposal.matched_customer?.account_no ?? "";
  if ((draft.customer_account_no || "") !== proposedCustomer) {
    changes.push("customer account corrected");
  }
  return changes;
}
