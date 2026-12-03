import assert from "node:assert/strict";
import test from "node:test";
import { validateConfirmRequest } from "../src/lib/confirm-policy";
import type { ConfirmCaseRequest, ParsedEmail } from "../src/lib/types";

const email: ParsedEmail = {
  from: "Laura <laura.mattila@posti.example>",
  fromEmail: "laura.mattila@posti.example",
  to: "asiakaspalvelu@kajo-energia.example",
  subject: "MyKajo",
  date: "Tue, 01 Dec 2026 16:00:00 +0200",
  messageId: "<t@mail.example>",
  body: "En pääse kirjautumaan MyKajoon.",
  raw: "",
};

function base(over: Partial<ConfirmCaseRequest> = {}): ConfirmCaseRequest {
  return {
    email,
    summary: "Customer cannot log in to MyKajo; password reset fails.",
    category_code: "APP",
    status: "assigned",
    triage_reason: null,
    customer_account_no: "A-200341",
    coordinator_confirmed: true,
    ...over,
  };
}

test("rejects CRM save without coordinator confirm", () => {
  const res = validateConfirmRequest(base({ coordinator_confirmed: false }));
  assert.equal(res.ok, false);
  if (!res.ok) assert.equal(res.code, "CONFIRMATION_REQUIRED");
});

test("assigned case resolves to Digi-tuki from routing list", () => {
  const res = validateConfirmRequest(base());
  assert.equal(res.ok, true);
  if (res.ok) assert.match(res.crm_outcome, /Digi-tuki/);
});

test("needs_triage is a valid single-case outcome", () => {
  const res = validateConfirmRequest(
    base({ status: "needs_triage", category_code: null, triage_reason: "Unclear" }),
  );
  assert.equal(res.ok, true);
  if (res.ok) assert.match(res.crm_outcome, /Needs triage/);
});

test("assigned without category is rejected", () => {
  const res = validateConfirmRequest(base({ category_code: null }));
  assert.equal(res.ok, false);
});
