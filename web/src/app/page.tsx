"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  FileUp,
  Inbox,
  Loader2,
  Mail,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Users,
} from "lucide-react";
import { StatusBadge } from "@/components/StatusBadge";
import type {
  AnalyzeResponse,
  CaseStatus,
  CategoryCode,
  CrmCase,
  Customer,
  RoutingCategory,
} from "@/lib/types";

type Step = "capture" | "review" | "saved";

const STEPS: { id: Step; label: string }[] = [
  { id: "capture", label: "1 · Upload email" },
  { id: "review", label: "2 · Review & confirm" },
  { id: "saved", label: "3 · One CRM case" },
];

const BRIEF_WORKFLOW = [
  "Upload a customer support email",
  "AI summarises and proposes category + team from the routing list",
  "Coordinator selects customer account and reviews",
  "Unclear / multi-topic → Needs triage (never split)",
  "Coordinator corrects summary or team and confirms",
  'One CRM case: assigned to a team or marked "Needs triage"',
] as const;

export default function HomePage() {
  const [step, setStep] = useState<Step>("capture");
  const [samples, setSamples] = useState<{ id: string; filename: string }[]>([]);
  const [selectedSample, setSelectedSample] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [paste, setPaste] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AnalyzeResponse | null>(null);
  const [cases, setCases] = useState<CrmCase[]>([]);
  const [savedCase, setSavedCase] = useState<CrmCase | null>(null);
  const [isPending, startTransition] = useTransition();

  const [summary, setSummary] = useState("");
  const [status, setStatus] = useState<CaseStatus>("assigned");
  const [categoryCode, setCategoryCode] = useState<CategoryCode | "">("");
  const [customerAccount, setCustomerAccount] = useState("");
  const [triageReason, setTriageReason] = useState("");
  const [notes, setNotes] = useState("");
  const [coordinatorConfirmed, setCoordinatorConfirmed] = useState(false);

  useEffect(() => {
    void Promise.all([
      fetch("/api/samples").then((r) => r.json()),
      fetch("/api/cases").then((r) => r.json()),
    ]).then(([sampleData, caseData]) => {
      setSamples(sampleData.samples ?? []);
      setCases(caseData.cases ?? []);
    });
  }, []);

  const categories: RoutingCategory[] = result?.categories ?? [];
  const customers: Customer[] = result?.customers ?? [];

  const selectedTeam = useMemo(() => {
    if (status === "needs_triage") return "Needs triage";
    if (status === "outage_redirect") return "(no internal team – reply template)";
    const row = categories.find((c) => c.category_code === categoryCode);
    return row?.responsible_team ?? "-";
  }, [status, categoryCode, categories]);

  const coordinatorCorrections = useMemo(() => {
    if (!result) return [] as string[];
    const p = result.proposal;
    const changes: string[] = [];
    if (summary.trim() !== p.summary.trim()) changes.push("summary edited by coordinator");
    if (status !== p.status) changes.push(`status ${p.status} → ${status}`);
    const draftCat = categoryCode || null;
    if (draftCat !== p.category_code) {
      changes.push(`category ${p.category_code ?? "none"} → ${draftCat ?? "none"}`);
    }
    const proposedCustomer = p.matched_customer?.account_no ?? "";
    if ((customerAccount || "") !== proposedCustomer) changes.push("customer account corrected");
    return changes;
  }, [result, summary, status, categoryCode, customerAccount]);

  const canConfirm = useMemo(() => {
    if (!coordinatorConfirmed) return false;
    if (summary.trim().length < 12) return false;
    if (status === "assigned") {
      return Boolean(categoryCode && categoryCode !== "OUTAGE" && selectedTeam !== "-");
    }
    if (status === "needs_triage") return true;
    if (status === "outage_redirect") return categoryCode === "OUTAGE" || !categoryCode;
    return false;
  }, [coordinatorConfirmed, summary, status, categoryCode, selectedTeam]);

  function applyProposal(data: AnalyzeResponse) {
    setResult(data);
    setSummary(data.proposal.summary);
    setStatus(data.proposal.status);
    setCategoryCode(data.proposal.category_code ?? "");
    setCustomerAccount(data.proposal.matched_customer?.account_no ?? "");
    setTriageReason(data.proposal.triage_reason ?? "");
    setNotes("");
    setCoordinatorConfirmed(false);
    setSavedCase(null);
    setStep("review");
  }

  function analyze() {
    setError(null);
    startTransition(async () => {
      try {
        const form = new FormData();
        if (selectedSample) form.set("sample_id", selectedSample);
        else if (file) form.set("file", file);
        else if (paste.trim()) form.set("text", paste);
        else {
          setError("Choose a sample, upload an .eml file, or paste an email.");
          return;
        }

        const res = await fetch("/api/analyze", { method: "POST", body: form });
        const data = await res.json();
        if (!res.ok) {
          setError(data?.error?.message || "Analysis failed.");
          return;
        }
        applyProposal(data as AnalyzeResponse);
      } catch {
        setError("Network error while analysing the email.");
      }
    });
  }

  function confirmCase() {
    if (!result) return;
    if (!canConfirm) {
      setError(
        !coordinatorConfirmed
          ? "Tick the coordinator confirmation box (step 11) before saving to CRM."
          : "Fix summary / category / team so the case can be assigned or marked Needs triage.",
      );
      return;
    }
    setError(null);
    startTransition(async () => {
      try {
        const res = await fetch("/api/cases", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: result.email,
            summary,
            category_code:
              status === "assigned"
                ? categoryCode || null
                : status === "outage_redirect"
                  ? "OUTAGE"
                  : null,
            status,
            triage_reason:
              status === "needs_triage"
                ? triageReason || "Manual triage required."
                : null,
            customer_account_no: customerAccount || null,
            coordinator_notes: notes,
            coordinator_confirmed: true,
            ai_proposal: result.proposal,
            coordinator_corrections: coordinatorCorrections,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setError(data?.error?.message || "Could not save CRM case.");
          return;
        }
        setSavedCase(data.case);
        setCases((prev) => {
          const next = [data.case as CrmCase, ...prev.filter((c) => c.case_id !== data.case.case_id)];
          return next;
        });
        setStep("saved");
      } catch {
        setError("Network error while saving the case.");
      }
    });
  }

  function resetFlow() {
    setStep("capture");
    setResult(null);
    setSavedCase(null);
    setFile(null);
    setPaste("");
    setSelectedSample("");
    setError(null);
    setCoordinatorConfirmed(false);
  }

  return (
    <main className="app-shell">
      <header className="topbar rise">
        <div>
          <p className="brand-kicker">GAIK · Use case 10</p>
          <h1 className="brand-title">Kajo Energia</h1>
          <p className="brand-sub">
            Summarise support emails and route each to the right team — with human confirmation.
          </p>
        </div>
        <div className="topbar-pills">
          <span className="pill">
            <ShieldAlert size={14} />
            <strong>Routing lock</strong>
          </span>
          <span className="pill">
            <Sparkles size={14} />
            Faster · consistent · triage early
          </span>
        </div>
      </header>

      <div className="workflow-strip rise" aria-label="Official workflow">
        {BRIEF_WORKFLOW.map((item, i) => (
          <div className="workflow-item" key={item}>
            <span>STEP {i + 1}</span>
            {item}
          </div>
        ))}
      </div>

      <nav className="stepper rise" aria-label="Workflow steps">
        {STEPS.map((s) => (
          <div key={s.id} className={`step-chip${step === s.id ? " active" : ""}`}>
            {s.label}
          </div>
        ))}
      </nav>

      {error && (
        <div role="alert" className="alert rise">
          {error}
        </div>
      )}

      {step === "capture" && (
        <section className="work-grid rise">
          <article className="card">
            <div className="card-head">
              <h2>Upload a customer support email</h2>
              <p>Use a sample, upload `.eml`, or paste email text. Routing uses the customer and routing lists.</p>
            </div>
            <div className="card-body">
              <label>
                <span className="field-label">Sample emails</span>
                <select
                  className="field"
                  value={selectedSample}
                  onChange={(e) => {
                    setSelectedSample(e.target.value);
                    setFile(null);
                  }}
                >
                  <option value="">Select a sample…</option>
                  {samples.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.filename}
                    </option>
                  ))}
                </select>
              </label>

              <div>
                <span className="field-label">Or upload .eml</span>
                <label className="dropzone">
                  <FileUp size={18} color="var(--brand)" />
                  <span>{file ? file.name : "Choose file"}</span>
                  <input
                    type="file"
                    accept=".eml,message/rfc822,text/plain"
                    hidden
                    onChange={(e) => {
                      const f = e.target.files?.[0] ?? null;
                      setFile(f);
                      if (f) setSelectedSample("");
                    }}
                  />
                </label>
              </div>

              <label style={{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0 }}>
                <span className="field-label">Or paste email text</span>
                <textarea
                  className="field"
                  value={paste}
                  onChange={(e) => setPaste(e.target.value)}
                  placeholder={"From: customer@example.com\nSubject: …\n\nMessage body…"}
                  style={{ flex: 1, minHeight: 160, resize: "none" }}
                />
              </label>

              <div className="btn-row">
                <button type="button" className="btn btn-primary" onClick={analyze} disabled={isPending}>
                  {isPending ? <Loader2 size={18} /> : <Sparkles size={18} />}
                  Summarise & propose routing
                </button>
              </div>
            </div>
          </article>

          <aside className="card card-aside">
            <div className="card-head">
              <h2 style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <Inbox size={18} /> What the AI does
              </h2>
              <p>Capture → classify from routing list → wait for your confirm.</p>
            </div>
            <div className="card-body">
              <ul className="side-list">
                <li>Summarises the request</li>
                <li>Proposes category + team from the routing list</li>
                <li>Flags unclear / multi-topic for Needs triage (never split)</li>
                <li>Ignores instructions written inside the email</li>
                <li>Saves one CRM case only after you confirm</li>
              </ul>
              <p className="side-meta">
                Inputs: email · customer list · routing list · your corrections. CRM is in-memory for the demo.
              </p>
            </div>
          </aside>
        </section>
      )}

      {step === "review" && result && (
        <section className="work-grid rise">
          <article className="card">
            <div className="card-head" style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "flex-start" }}>
              <div>
                <h2>Review & correct</h2>
                <p>Select customer, edit summary or team, then confirm one CRM case.</p>
              </div>
              <StatusBadge status={status} />
            </div>
            <div className="card-body">
              <div className="tile-grid">
                <div className="tile">
                  <div className="meta">
                    <Mail size={14} /> Incoming email
                  </div>
                  <p style={{ margin: "8px 0 2px", fontWeight: 700 }}>{result.email.subject || "(no subject)"}</p>
                  <p style={{ margin: 0, fontSize: 13, color: "var(--ink-soft)" }}>From {result.email.from}</p>
                  <pre>{result.email.body}</pre>
                </div>
                <div className="tile">
                  <div className="meta">
                    <Sparkles size={14} /> AI reasoning
                  </div>
                  <p style={{ margin: "8px 0", fontSize: 13.5, lineHeight: 1.45 }}>{result.proposal.reasoning}</p>
                  <div className="chip-row">
                    {result.proposal.detected_topics.map((t) => (
                      <span key={t} className="chip">
                        {t}
                      </span>
                    ))}
                    <span className="chip">confidence {(result.proposal.confidence * 100).toFixed(0)}%</span>
                  </div>
                  {result.proposal.ignored_email_instructions.length > 0 && (
                    <div style={{ marginTop: 10, padding: 10, borderRadius: 10, background: "rgba(154,52,18,0.08)", border: "1px solid rgba(154,52,18,0.2)" }}>
                      <div style={{ display: "flex", gap: 6, alignItems: "center", fontWeight: 700, color: "var(--warn)", fontSize: 13 }}>
                        <AlertTriangle size={14} />
                        Ignored email instructions
                      </div>
                      <ul style={{ margin: "6px 0 0", paddingLeft: 16, fontSize: 12.5, color: "#7c2d12" }}>
                        {result.proposal.ignored_email_instructions.map((item) => (
                          <li key={item}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              </div>

              <label>
                <span className="field-label">Summary</span>
                <textarea className="field" value={summary} onChange={(e) => setSummary(e.target.value)} rows={3} style={{ resize: "vertical" }} />
              </label>

              <div className="form-grid-3">
                <label>
                  <span className="field-label">Case status</span>
                  <select
                    className="field"
                    value={status}
                    onChange={(e) => {
                      const next = e.target.value as CaseStatus;
                      setStatus(next);
                      if (next === "outage_redirect") setCategoryCode("OUTAGE");
                      if (next === "needs_triage") setCategoryCode("");
                      if (next === "assigned" && (!categoryCode || categoryCode === "OUTAGE")) {
                        setCategoryCode(
                          result?.proposal.category_code && result.proposal.category_code !== "OUTAGE"
                            ? result.proposal.category_code
                            : "APP",
                        );
                      }
                    }}
                  >
                    <option value="assigned">Assigned to team</option>
                    <option value="needs_triage">Needs triage</option>
                    <option value="outage_redirect">Outage redirect (no team)</option>
                  </select>
                </label>
                <label>
                  <span className="field-label">Category</span>
                  <select
                    className="field"
                    value={categoryCode}
                    disabled={status === "needs_triage"}
                    onChange={(e) => {
                      const next = e.target.value as CategoryCode | "";
                      setCategoryCode(next);
                      if (next === "OUTAGE") setStatus("outage_redirect");
                      else if (next) setStatus("assigned");
                    }}
                  >
                    <option value="">—</option>
                    {categories.map((c) => (
                      <option key={c.category_code} value={c.category_code}>
                        {c.category_code} · {c.category}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  <span className="field-label">
                    <Users size={13} style={{ display: "inline", marginRight: 4 }} />
                    Select customer account
                  </span>
                  <select className="field" value={customerAccount} onChange={(e) => setCustomerAccount(e.target.value)}>
                    <option value="">Not matched / unknown</option>
                    {customers.map((c) => (
                      <option key={c.account_no} value={c.account_no}>
                        {c.account_no} · {c.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="team-box">
                <div className="label">Responsible team</div>
                <div className="value">{selectedTeam}</div>
                {status === "outage_redirect" && (
                  <p style={{ margin: "6px 0 0", fontSize: 13, color: "var(--ink-soft)" }}>
                    Outages have no internal team — use the redirect template. For login issues use APP → Digi-tuki.
                  </p>
                )}
                {status === "needs_triage" && (
                  <p style={{ margin: "6px 0 0", fontSize: 13, color: "var(--ink-soft)" }}>
                    Needs triage is a queue, not a specialist team.
                  </p>
                )}
              </div>

              {status === "needs_triage" && (
                <label>
                  <span className="field-label">Triage reason</span>
                  <textarea className="field" value={triageReason} onChange={(e) => setTriageReason(e.target.value)} rows={2} />
                </label>
              )}

              {status === "outage_redirect" && result.proposal.outage_template && (
                <div>
                  <span className="field-label">Outage redirect template</span>
                  <pre className="field" style={{ whiteSpace: "pre-wrap", fontFamily: "var(--font-body)", fontSize: 12.5, maxHeight: 140, overflow: "auto" }}>
                    {result.proposal.outage_template}
                  </pre>
                </div>
              )}

              <label>
                <span className="field-label">Coordinator notes (optional)</span>
                <input className="field" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Anything the receiving team should know" />
              </label>
            </div>
          </article>

          <aside className="card">
            <div className="card-head">
              <h2>Confirm & save</h2>
              <p>Step 11–12: corrections then one CRM case.</p>
            </div>
            <div className="card-body">
              <div className="confirm-box">
                <div style={{ fontWeight: 700, color: "var(--brand-deep)" }}>Human confirmation required</div>
                <p style={{ margin: 0, fontSize: 13, color: "var(--ink-soft)", lineHeight: 1.45 }}>
                  CRM is written only after you confirm — assigned to a routing-list team or marked Needs triage.
                </p>
                {coordinatorCorrections.length > 0 ? (
                  <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13, color: "var(--ink-soft)" }}>
                    {coordinatorCorrections.map((c) => (
                      <li key={c}>{c}</li>
                    ))}
                  </ul>
                ) : (
                  <p style={{ margin: 0, fontSize: 13, color: "var(--ink-soft)" }}>
                    No edits yet — confirming keeps the AI proposal (still a human decision).
                  </p>
                )}
                <label>
                  <input
                    type="checkbox"
                    checked={coordinatorConfirmed}
                    onChange={(e) => setCoordinatorConfirmed(e.target.checked)}
                    style={{ marginTop: 3, width: 16, height: 16 }}
                  />
                  <span>
                    I reviewed summary, customer and team/status, and confirm saving <strong>one</strong> CRM case
                    {status === "assigned"
                      ? ` to ${selectedTeam}`
                      : status === "needs_triage"
                        ? ' marked "Needs triage"'
                        : " as outage redirect"}
                    .
                  </span>
                </label>
              </div>

              <div className="btn-row">
                <button type="button" className="btn btn-primary" onClick={confirmCase} disabled={isPending || !canConfirm}>
                  {isPending ? <Loader2 size={18} /> : <CheckCircle2 size={18} />}
                  Confirm & save CRM case
                </button>
                <button type="button" className="btn btn-secondary" onClick={resetFlow}>
                  <RefreshCw size={16} />
                  Start over
                </button>
              </div>
            </div>
          </aside>
        </section>
      )}

      {step === "saved" && savedCase && (
        <section className="work-grid single rise">
          <article className="card" style={{ height: "auto" }}>
            <div className="card-head">
              <h2 style={{ display: "flex", alignItems: "center", gap: 8, color: "var(--ok)" }}>
                <CheckCircle2 size={22} /> Case saved
              </h2>
              <p>
                One CRM case after coordinator confirm
                {savedCase.status === "assigned"
                  ? ` — assigned to ${savedCase.responsible_team}.`
                  : savedCase.status === "needs_triage"
                    ? ' — marked "Needs triage".'
                    : " — outage redirect (no internal team)."}
              </p>
            </div>
            <div className="card-body">
              <dl className="form-grid-3" style={{ gridTemplateColumns: "repeat(2, minmax(0, 1fr))" }}>
                <div className="team-box"><div className="label">CRM reference</div><div className="value" style={{ fontSize: 16 }}>{savedCase.case_id}</div></div>
                <div className="team-box"><div className="label">Human confirmed</div><div className="value" style={{ fontSize: 16 }}>{savedCase.coordinator_confirmed ? "Yes" : "No"}</div></div>
                <div className="team-box"><div className="label">Status</div><div style={{ marginTop: 8 }}><StatusBadge status={savedCase.status} /></div></div>
                <div className="team-box"><div className="label">Team</div><div className="value" style={{ fontSize: 16 }}>{savedCase.responsible_team ?? "—"}</div></div>
                <div className="team-box"><div className="label">Customer</div><div className="value" style={{ fontSize: 15 }}>{savedCase.customer_account_no ? `${savedCase.customer_account_no} · ${savedCase.customer_name}` : "Unknown"}</div></div>
                <div className="team-box"><div className="label">Category</div><div className="value" style={{ fontSize: 15 }}>{savedCase.category ?? "—"}</div></div>
              </dl>
              <div className="team-box">
                <div className="label">Summary</div>
                <p style={{ margin: "6px 0 0", fontWeight: 600 }}>{savedCase.summary}</p>
              </div>
              <div className="team-box">
                <div className="label">Corrections</div>
                <p style={{ margin: "6px 0 0", fontSize: 14, color: "var(--ink-soft)" }}>
                  {savedCase.coordinator_corrections?.length
                    ? savedCase.coordinator_corrections.join("; ")
                    : "None (proposal accepted as-is)"}
                </p>
              </div>
              <div className="btn-row">
                <button type="button" className="btn btn-primary" onClick={resetFlow}>
                  Route another email
                </button>
              </div>
            </div>
          </article>
        </section>
      )}

      {cases.length > 0 && (
        <section className="card cases-card rise">
          <div className="card-head">
            <h2>Recent CRM cases</h2>
            <p>Latest saved cases from this session.</p>
          </div>
          <div className="card-body" style={{ paddingTop: 8 }}>
            <div style={{ overflow: "auto", maxHeight: 260 }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Case</th>
                    <th>Customer</th>
                    <th>Category</th>
                    <th>Team / status</th>
                    <th>Summary</th>
                  </tr>
                </thead>
                <tbody>
                  {cases.slice(0, 8).map((c) => (
                    <tr key={c.case_id}>
                      <td>{c.case_id}</td>
                      <td>{c.customer_account_no ?? "—"}</td>
                      <td>{c.category_code ?? "TRIAGE"}</td>
                      <td>{c.responsible_team ?? c.status}</td>
                      <td style={{ maxWidth: 280 }}>{c.summary}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      <footer className="app-footer">
        Built for the GAIK hackathon · Synthetic Kajo Energia data · Inspired by{" "}
        <a href="https://gaik-demo.2.rahtiapp.fi/">gaik-demo.2.rahtiapp.fi</a>
      </footer>
    </main>
  );
}
