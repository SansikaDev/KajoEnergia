export type CategoryCode =
  | "BILL"
  | "CONT"
  | "METER"
  | "APP"
  | "EV"
  | "SOLAR"
  | "PRIV"
  | "COMP"
  | "OUTAGE";

export interface RoutingCategory {
  category_code: CategoryCode;
  category: string;
  responsible_team: string;
  covers: string;
}

export interface Customer {
  account_no: string;
  name: string;
  email: string;
  city: string;
  product: string;
}

export interface ParsedEmail {
  from: string;
  fromEmail: string;
  to: string;
  subject: string;
  date: string;
  messageId: string;
  body: string;
  raw: string;
}

export type CaseStatus = "assigned" | "needs_triage" | "outage_redirect";

export interface RoutingProposal {
  summary: string;
  category_code: CategoryCode | null;
  category: string | null;
  responsible_team: string | null;
  status: CaseStatus;
  triage_reason: string | null;
  confidence: number;
  matched_customer: Customer | null;
  ignored_email_instructions: string[];
  outage_template: string | null;
  reasoning: string;
  detected_topics: string[];
}

export interface CrmCase {
  case_id: string;
  created_at: string;
  customer_account_no: string | null;
  customer_name: string | null;
  summary: string;
  category_code: CategoryCode | null;
  category: string | null;
  responsible_team: string | null;
  status: CaseStatus;
  triage_reason: string | null;
  email_from: string;
  email_subject: string;
  email_date: string;
  coordinator_notes: string;
  /** Always true for saved cases - CRM write requires human confirm (UC step 11–12). */
  coordinator_confirmed: boolean;
  /** AI proposal snapshot at confirm time (audit). */
  ai_proposal: {
    summary: string;
    category_code: CategoryCode | null;
    status: CaseStatus;
    responsible_team: string | null;
  } | null;
  /** Human edits vs AI proposal. */
  coordinator_corrections: string[];
  idempotency_key: string;
}

export interface AnalyzeResponse {
  email: ParsedEmail;
  proposal: RoutingProposal;
  categories: RoutingCategory[];
  customers: Customer[];
}

export interface ConfirmCaseRequest {
  email: ParsedEmail;
  summary: string;
  category_code: CategoryCode | null;
  status: CaseStatus;
  triage_reason: string | null;
  customer_account_no: string | null;
  coordinator_notes?: string;
  /** Step 11 gate: must be true - AI never auto-saves. */
  coordinator_confirmed: boolean;
  ai_proposal?: RoutingProposal | null;
  coordinator_corrections?: string[];
  /** Prevents double-submit of the same confirm. */
  idempotency_key?: string;
}
