# UC10 evaluation pack - Support Email Review & Routing

Mapped to the hackathon criteria (C1–C7) and the [GAIK planning tools](https://gaik.ai/hackathon-planning-tools/) (GenAI product canvas, adoption factors, value evaluation).

**Official brief point-by-point:** see [`BRIEF_COVERAGE.md`](./BRIEF_COVERAGE.md) - every upload → summarise → customer select → triage → confirm → one CRM case requirement is covered, including the routing-lock against email-embedded instructions.

---

## C1 · Problem fit & business value

### Problem
A support coordinator at an energy retailer reads every inbound email, writes a summary, picks a category, and assigns a team. At volume this is slow and inconsistent; wrong routing delays resolution.

### Target users & needs
| User | Need |
|---|---|
| Support coordinators (primary) | Faster, consistent first-pass triage with editable AI proposals |
| Support teams | Cleaner cases: one summary, one category, correct queue |
| Customers | Faster handling; unclear cases escalate early instead of bouncing |

### Business value (value evaluation lens)
| Value type | Expected benefit |
|---|---|
| Operational | Less coordinator time per email; fewer misroutes / reassignments |
| Economic | Lower cost-to-serve; shorter time-to-first-team-touch |
| Informational | Structured case fields + explicit triage reasons |
| Social / emotional | Less cognitive load; clearer hand-offs; customers feel heard sooner |

### Assumptions
- One email → **one** CRM case (never auto-split)
- Company routing list + rules are authoritative
- Synthetic Kajo Energia data stands in for a real retailer
- Coordinator remains the decision owner (human-in-the-loop)

### Limitations
- CRM save is an **in-memory demo store** (not Salesforce/Dynamics)
- Default routing is a **GAIK-aligned rule/LLM hybrid** in TypeScript (see C2 / C4)
- No mailbox IMAP/Graph connector yet - upload / paste / samples only
- Languages covered in samples: FI / EN / SV; not exhaustively evaluated

---

## C2 · Use of GAIK components

Knowledge-work mapping from the UC brief:

| Knowledge work | GAIK idea | In this solution |
|---|---|---|
| **Capture** | Extractor / parser | Email parse + structured field extraction (`summary`, topics, customer hints, ignored instructions) |
| **Access** | Knowledge / tabular access | Routing list, routing rules, customer list loaded as company knowledge |
| **Synthesis** | Classifier + synthesis | Category/team proposal, triage decision, outage template selection |

### Component selection (meaningful, not decorative)

| GAIK component | Role here | Implementation status |
|---|---|---|
| **Document Classifier** | Assign category from the company class list (with confidence + reasoning) | Implemented as `web/src/lib/gaik/classifier.ts` (GAIK-pattern port). Optional live `gaik` Python Classifier: *planned* (needs Python ≥3.11 + `gaik`) |
| **Extractor** | Fill structured case fields from free-text email | Implemented as `web/src/lib/gaik/extractor.ts` (GAIK-pattern port) |
| **Module pipeline** | Capture → classify → synthesise → human confirm | `web/src/lib/gaik/pipeline.ts` orchestrates end-to-end |
| Demo UX pattern | [gaik-demo.2.rahtiapp.fi](https://gaik-demo.2.rahtiapp.fi/) style: upload → process → review | Next.js coordinator console in `web/` |

Why this selection: UC10 is classic **classify + extract + human gate**, the same pattern as GAIK helpdesk / document→structured-data demos - not RAG chat, not report writer.

### Configuration
- Categories & teams: `01_reference/routing_list.csv`
- Business rules: `01_reference/routing_rules.md` (COMP/PRIV priority, no email-instruction override, phishing → triage, outage → template)
- Optional LLM refinement: `OPENAI_API_KEY` (never allowed to drop instruction-stripping / safety baseline)

---

## C3 · Workflow coherence

```
Upload / sample / paste
        ↓
Parse email (capture)
        ↓
Strip manipulative instructions (safety)
        ↓
Extract structured fields + classify category
        ↓
Decision: assigned | needs_triage | outage_redirect
        ↓
Human review: customer, summary, category/team  ← coordinator
        ↓
Confirm → one CRM case reference
```

**Decision points**
1. Phishing / spam → Needs triage (no links opened)
2. Multi-topic unrelated → Needs triage (do not split)
3. Unclear request → Needs triage
4. OUTAGE → redirect template, no internal team
5. COMP / PRIV priority rules override competing topics
6. Coordinator may correct any field before save

UI steps mirror this: **1 Upload → 2 Review & route → 3 CRM case**.

---

## C4 · Submission completeness & transparency

### What works now
- Full coordinator UI + APIs
- Deterministic routing on all **14** sample emails (see tests)
- Instruction-injection resistance (SUP-09)
- Customer matching from account no. / email / name
- Outage redirect template (FI/EN/SV)
- Optional OpenAI refinement with rule baseline retained
- Smoke + unit tests

### What is simulated
- CRM persistence (in-process memory, resets on server restart)
- “AI” default path without API key = GAIK-pattern classifier/extractor rules (not the hosted `gaik` Python package)
- No real mailbox poller; no SSO; no production audit log

### Still to build (roadmap)
1. Wire official `gaik` Python **DocumentClassifier** + **DataExtractor** (Python ≥3.11) behind the same `/api/analyze` contract
2. Persist cases to a real CRM / ticketing API
3. Mailbox connector (Graph / IMAP) with PII redaction before model calls
4. Coordinator analytics: misroute rate, triage rate, time-to-confirm
5. LLM-as-judge sampling for summary quality (GAIK judge component)

### How to run & evaluate
See root `README.md`. Quick path:

```bash
cd web && npm install && npm run dev
# another terminal
cd web && npm test && npm run smoke
```

---

## C5 · Adoption & impact

Using the **critical factors of GenAI adoption** canvas:

| Factor | Fit for a real support workplace |
|---|---|
| People | Coordinators keep ownership; teams receive clearer cases - role stays, workload shifts |
| Process | First-line reading/summarising/routing becomes “review & confirm”; escalations formalised as Needs triage |
| Organisation | Needs a maintained routing list owner; change control for categories/teams |
| Technology | Starts as upload console; later mailbox + CRM; works offline-rules-first if LLM unavailable |

### Process changes
- Before: read → rewrite summary → pick team → create case (all manual)
- After: AI proposal → coordinator edits → one-click case create
- New: explicit triage queue for unclear / multi-topic / security

### How benefits are measured (value evaluation framework)
| KPI | How to measure |
|---|---|
| Time per routed email | Coordinator stopwatch / analytics on confirm latency |
| Misroute / bounce rate | % cases reassigned within 48h |
| Triage precision | % Needs triage that truly needed a human (spot checks) |
| Instruction-injection incidents | Count of ignored-instruction flags vs wrong auto-routes |
| Customer time-to-first-response | CRM timestamps by queue |

Pilot suggestion: 2 weeks parallel run (AI proposal hidden vs shown) on one coordinator cohort.

---

## C6 · Code / instructions quality

| Area | Approach |
|---|---|
| Structure | `lib/gaik/{extractor,classifier,pipeline}.ts` + API routes + UI |
| Config | `.env.example` / `.env.local`; no secrets in repo |
| Errors | Consistent `{ error: { code, message } }`; no stack traces to client |
| Reproducibility | Synthetic data in-repo; `npm test` ground truth for SUP-01…14 |
| Maintainability | Routing rules encoded once; CSV is source of category/team labels |

---

## C7 · Responsible AI

| Topic | How we address it |
|---|---|
| Human oversight | Coordinator must confirm; AI never auto-writes CRM without review |
| Prompt / email injection | Instructions inside email are content, not commands (rule 5 + stripper) |
| Privacy | Demo uses synthetic data; production must minimise PII sent to LLMs, log retention, DPA with provider |
| Security | Phishing → triage; UI warns not to open links |
| EU AI Act (preliminary) | Workplace support routing assistant with human-in-the-loop → likely **not high-risk** under Annex III as designed, but still needs transparency, human oversight, logging, and accuracy monitoring. Not used for employment, credit, or biometric decisions. Formal screening should use GAIK’s EU AI Act demo before production. |
| Limitations disclosed | Confidence + reasoning shown; triage when uncertain |

---

## GenAI product canvas (summary)

| Block | Content |
|---|---|
| User | Support coordinator |
| Problem | Manual summarise + route at volume |
| GenAI job | Capture request, classify category, propose team, flag triage |
| Data | Emails + routing list + customers (synthetic here) |
| HITL | Review summary/customer/team → confirm |
| Success | Faster consistent routing; fewer misroutes; safe handling of unclear/phishing |
| Risks | Misclassification, PII leakage to LLM, over-trust - mitigated by HITL + rules baseline |
