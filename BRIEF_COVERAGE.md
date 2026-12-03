# GAIK UC10 brief → solution coverage

Official task: *Summarise incoming customer support emails and route each to the right team.*

| Brief requirement | Covered? | Where / how |
|---|---|---|
| **Problem:** coordinator reads every email, writes summary, picks category/team - slow & inconsistent | Yes | UI problem statement + `EVALUATION.md` C1 |
| **Upload** a customer support email | Yes | Step 1: sample / `.eml` upload / paste → `POST /api/analyze` |
| **AI summarises** the request | Yes | Extractor + classifier → `proposal.summary` |
| **Proposes category and team from the routing list** | Yes | `01_reference/routing_list.csv` via `classifier.ts` |
| **Coordinator selects the customer account** | Yes | Customer dropdown (customer list) on review step |
| **Reviews the proposal** | Yes | Review panel: email, reasoning, editable fields |
| **Unclear or multi-topic → Needs triage** (not split) | Yes | Rules 1–2 in `classifier.ts`; samples SUP-03, SUP-10 |
| **Coordinator corrects summary or team and confirms** | Yes | Editable fields + required confirm checkbox; server rejects without confirm |
| **One CRM case** assigned to a team **or** marked **"Needs triage"** | Yes | `confirm-policy.ts` + `crm.ts`; idempotent one-case save |
| **Routing rules cannot be overridden by instructions inside the email** | Yes | Instruction stripper + rule 5; SUP-09; LLM cannot change routing |
| **Input:** support email · customer list · routing list · coordinator corrections | Yes | `02_support_emails`, `customer_list.csv`, `routing_list.csv`, review edits |
| **Value:** faster/consistent routing, early triage, anti-manipulation, less workload | Yes | Stated in UI + `EVALUATION.md` C1/C5 |

### Also implemented from `routing_rules.md` (PDF detail)
| Rule | Covered? |
|---|---|
| One case only; never split | Yes |
| COMP priority over billing side-issue | Yes (SUP-07, SUP-14) |
| PRIV for GDPR even with marketing | Yes (SUP-08) |
| OUTAGE → redirect template, no team | Yes (SUP-05) - special case of routing list |
| Phishing/spam → Needs triage | Yes (SUP-11) |

### Accuracy note
CRM persistence in this hackathon build is an **in-memory demo store** (transparent in README). Behaviour of steps 11–12 matches the brief; a production CRM API would replace `web/src/lib/crm.ts` only.
