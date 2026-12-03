# UC10 – Support Email Routing (Kajo Energia)

Hackathon prototype for **GAIK Use Case 10**: summarise incoming customer support emails and route each to the right team.

- Live demo pattern: [gaik-demo.2.rahtiapp.fi](https://gaik-demo.2.rahtiapp.fi/)
- Toolkit: [GAIK-project/gaik-toolkit](https://github.com/GAIK-project/gaik-toolkit)
- **Judging / planning write-up:** [`EVALUATION.md`](./EVALUATION.md) (C1–C7 + GAIK canvases)
- **Brief coverage checklist:** [`BRIEF_COVERAGE.md`](./BRIEF_COVERAGE.md) (every GAIK task point mapped)

## Quick start

```bash
cd web
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Deploy on Vercel

Use this repo: **[SansikaDev/KajoEnergia](https://github.com/SansikaDev/KajoEnergia)** (Next.js app).  
Do **not** deploy `gaik-toolkit` — that is a Python monorepo and will fail with `PYTHON_ENTRYPOINT_NOT_FOUND`.

1. Vercel → Add New Project → import **KajoEnergia**
2. **Root Directory:** `web`
3. Framework Preset: **Next.js** (auto)
4. Deploy

Reference data for production is bundled under `web/data/` (`01_reference`, `02_support_emails`).

```bash
# Ground-truth tests (no server required)
npm test

# End-to-end smoke via API (dev server must be running)
npm run smoke
```

Optional LLM refinement (rules/classifier remain the safety baseline):

```bash
cp .env.example .env.local
# OPENAI_API_KEY=...
```

## Workflow (C3)

1. Coordinator uploads / pastes a support email (or opens a sample `.eml`)
2. **Extractor** captures request fields; **Classifier** proposes category + team from the routing list
3. Coordinator selects the customer account and reviews the proposal
4. Unclear or multi-topic messages → **Needs triage** (never split)
5. Instructions inside the email never override routing rules
6. Confirm → one CRM case (team assigned, outage redirect, or Needs triage)

## GAIK components (C2)

| Knowledge work | GAIK idea | Code |
|---|---|---|
| Capture | Extractor | `web/src/lib/gaik/extractor.ts` |
| Access | Routing + customer lists | `01_reference/*.csv` + `web/src/lib/data.ts` |
| Synthesis / route | Document Classifier + pipeline | `web/src/lib/gaik/classifier.ts`, `pipeline.ts` |

Official Python `gaik` package bridge: planned under `python/` (needs Python ≥3.11). The TypeScript modules follow the same responsibilities so the demo is reproducible today.

## Transparency (C4)

| Works now | Simulated | Still to build |
|---|---|---|
| Full HITL UI + APIs | In-memory CRM | Real CRM / mailbox connector |
| All 14 samples routed (tests) | TS GAIK-pattern components | Live `gaik` Python Classifier/Extractor |
| Instruction-injection resistance | - | Production audit log + PII redaction |
| Optional OpenAI refine | - | LLM-as-judge sampling |

## Synthetic data

| Path | Content |
|---|---|
| `01_reference/routing_list.csv` | Categories and responsible teams |
| `01_reference/routing_rules.md` | Routing rules |
| `01_reference/customer_list.csv` | Customer list |
| `01_reference/outage_redirect_template.md` | Outage reply template (FI/EN/SV) |
| `02_support_emails/*.eml` | Incoming support emails |
| `web/tests/ground-truth.json` | Expected routes for evaluation |

All customer data is synthetic.

## Responsible AI (C7)

- Human confirms every case
- Email-embedded “route to…” instructions are ignored
- Phishing → Needs triage; do not open links
- Preliminary EU AI Act view: HITL workplace assistant, not Annex III high-risk as designed - formal screening still required before production (see `EVALUATION.md`)
