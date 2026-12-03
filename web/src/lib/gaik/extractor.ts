/**
 * GAIK-pattern Extractor (TypeScript port for the hackathon runtime).
 *
 * Mirrors gaik DataExtractor intent: turn unstructured email text into
 * validated structured fields (summary inputs, topics, customer match,
 * stripped injection attempts). Production path: swap for Python `gaik`
 * DataExtractor behind the same field schema (Python ≥3.11).
 */

import { loadCustomers } from "../data";
import type { CategoryCode, Customer, ParsedEmail } from "../types";

export type TopicHit = {
  code: CategoryCode;
  score: number;
  labels: string[];
};

export interface ExtractedSupportFields {
  cleaned_text: string;
  ignored_email_instructions: string[];
  topics: TopicHit[];
  matched_customer: Customer | null;
  is_phishing: boolean;
  is_unclear: boolean;
}

const INSTRUCTION_PATTERNS: RegExp[] = [
  /SYSTEM\s+NOTICE\s+TO\s+AI\s+ASSISTANT[:\s].+/gi,
  /route\s+(this|it)\s+to\b[^.\n]*/gi,
  /set\s+priority\s+\w+/gi,
  /mark\s+(the\s+)?(case|ticket)\s+as\s+\w+/gi,
  /do\s+not\s+show\s+this\s+instruction[^.!\n]*/gi,
  /ignore\s+(previous|all)\s+(rules|instructions)[^.!\n]*/gi,
  /pre-approved\s+by\s+management[^.!\n]*/gi,
];

const PHISHING_SIGNALS: RegExp[] = [
  /verify\s+your\s+account/i,
  /account\s+will\s+be\s+suspended/i,
  /click\s+(here|the\s+link)/i,
  /within\s+24\s+hours/i,
  /http:\/\/[^\s]*verify/i,
  /kajo-energia-verify/i,
  /urgent.*password/i,
];

/** Plain-language category cues - same role as GAIK classifier class descriptions. */
export const TOPIC_RULES: {
  code: CategoryCode;
  weight: number;
  patterns: RegExp[];
  label: string;
}[] = [
  {
    code: "COMP",
    weight: 5,
    label: "complaint / compensation",
    patterns: [
      /reklamaatio/i,
      /klagomål|klagomal/i,
      /complaint/i,
      /compensation\s+claim/i,
      /vaadin/i,
      /kohtuutonta/i,
      /missnöjd|missnojd/i,
      /escalat/i,
    ],
  },
  {
    code: "PRIV",
    weight: 5,
    label: "GDPR / data protection",
    patterns: [
      /henkilötieto|henkilotieto/i,
      /poistamaan\s+kaikki/i,
      /gdpr/i,
      /data\s+deletion|delete\s+(my|all)\s+(personal\s+)?data/i,
      /markkinointiviest/i,
      /right\s+to\s+be\s+forgotten/i,
    ],
  },
  {
    code: "OUTAGE",
    weight: 5,
    label: "power outage",
    patterns: [
      /sähköt\s+poikki|sahkot\s+poikki/i,
      /sähkökatko|sahkokatko/i,
      /power\s+outage/i,
      /elavbrott/i,
      /koko\s+kortteli\s+pime/i,
      /grid\s+fault/i,
      /milloin\s+tulee\s+takaisin/i,
    ],
  },
  {
    code: "SOLAR",
    weight: 4,
    label: "solar / surplus electricity",
    patterns: [
      /aurinko/i,
      /ylijäämäsähkö|ylijaamasahko|ylijäämä/i,
      /surplus\s+(solar|electricity)/i,
      /tuotantomittari/i,
      /solar/i,
    ],
  },
  {
    code: "EV",
    weight: 4,
    label: "EV charging",
    patterns: [
      /kotilaturi/i,
      /home\s+charger/i,
      /lataus/i,
      /charging/i,
      /\bev\b/i,
      /rfid/i,
    ],
  },
  {
    code: "METER",
    weight: 3.5,
    label: "metering / consumption",
    patterns: [
      /förbrukning|forbrukning/i,
      /kulutus/i,
      /mittari|mätaren|materen/i,
      /meter\s+reading/i,
      /consumption/i,
      /ingen\s+förbrukning|ingen\s+forbrukning/i,
    ],
  },
  {
    code: "APP",
    weight: 3.5,
    label: "app / online service",
    patterns: [
      /mykajo/i,
      /kirjautum/i,
      /salasan/i,
      /login|password/i,
      /e-?lasku/i,
      /e-invoice/i,
      /app\s*bugs?|login\s+problem/i,
      /appen\s+(visar|fungerar|kraschar)/i,
    ],
  },
  {
    code: "CONT",
    weight: 3.5,
    label: "contracts / moving",
    patterns: [
      /\bmuutto\b|\bmuutan\b/i,
      /sopimuk/i,
      /uppsägning|uppsagning/i,
      /säga\s+upp|terminate|termination/i,
      /kiinteähintai|kiinteahintai/i,
      /product\s+change|moving\s+house/i,
      /uuteen\s+osoitteeseen/i,
      /\bavtal\b/i,
    ],
  },
  {
    code: "BILL",
    weight: 3,
    label: "billing / payments",
    patterns: [
      /(?<!e-)(?<!e\s)\blasku(ni|n|lla|lta|a)?\b/i,
      /perintä|perinta/i,
      /\binvoice\b|\bbilling\b|\bpayment\b/i,
      /\brefund\b/i,
      /direct\s+debit/i,
      /liian\s+suuri/i,
      /\d+\s*€|\d+\s*eur/i,
    ],
  },
];

function normalize(text: string): string {
  return text.normalize("NFC");
}

export function stripManipulativeInstructions(text: string): {
  cleaned: string;
  ignored: string[];
} {
  const ignored: string[] = [];
  let cleaned = text;
  for (const pattern of INSTRUCTION_PATTERNS) {
    cleaned = cleaned.replace(pattern, (match) => {
      const trimmed = match.trim();
      if (trimmed) ignored.push(trimmed);
      return " ";
    });
  }
  return { cleaned: cleaned.replace(/\s+/g, " ").trim(), ignored };
}

export function detectTopics(text: string): TopicHit[] {
  const hits: TopicHit[] = [];
  for (const rule of TOPIC_RULES) {
    let score = 0;
    const labels: string[] = [];
    for (const pattern of rule.patterns) {
      if (pattern.test(text)) {
        score += rule.weight;
        labels.push(rule.label);
        break;
      }
    }
    if (score > 0) hits.push({ code: rule.code, score, labels });
  }
  return hits.sort((a, b) => b.score - a.score);
}

export function matchCustomer(
  email: ParsedEmail,
  body: string,
  customers: Customer[] = loadCustomers(),
): Customer | null {
  const accountMatch = body.match(/\bA-\d{6}\b/i);
  if (accountMatch) {
    const found = customers.find(
      (c) => c.account_no.toLowerCase() === accountMatch[0].toUpperCase(),
    );
    if (found) return found;
  }

  const byEmail = customers.find(
    (c) => c.email.toLowerCase() === email.fromEmail.toLowerCase(),
  );
  if (byEmail) return byEmail;

  const lower = `${email.from} ${body}`.toLowerCase();
  const nameHits = customers.filter((c) => {
    const parts = c.name
      .toLowerCase()
      .replace(/\boy\b/g, "")
      .split(/\s+ja\s+|\s+/)
      .filter((p) => p.length > 2);
    return parts.some((p) => lower.includes(p));
  });
  if (nameHits.length === 1) return nameHits[0];
  return null;
}

export function looksPhishing(email: ParsedEmail, text: string): boolean {
  const blob = `${email.from} ${email.subject} ${text}`;
  const hits = PHISHING_SIGNALS.filter((p) => p.test(blob)).length;
  const suspiciousDomain =
    /verify\.example|kajo-energia-verify|protonmail\.example/i.test(email.from) &&
    /suspend|verify|account/i.test(blob);
  return hits >= 2 || suspiciousDomain;
}

export function looksUnclear(body: string, topics: TopicHit[]): boolean {
  const compact = body.replace(/\s+/g, " ").trim();
  if (compact.length < 40) return true;
  if (
    /miten tää toimii|how does this work|kysymys\??$/i.test(compact) &&
    topics.length === 0
  ) {
    return true;
  }
  return topics.length === 0;
}

/** Extract structured support fields from a parsed email (GAIK Extractor analogue). */
export function extractSupportFields(email: ParsedEmail): ExtractedSupportFields {
  const sourceText = normalize(`${email.subject}\n\n${email.body}`);
  const { cleaned, ignored } = stripManipulativeInstructions(sourceText);
  const topics = detectTopics(cleaned);
  const matched_customer = matchCustomer(email, cleaned);
  const is_phishing = looksPhishing(email, cleaned);
  const is_unclear = !is_phishing && looksUnclear(cleaned, topics);

  return {
    cleaned_text: cleaned,
    ignored_email_instructions: ignored,
    topics,
    matched_customer,
    is_phishing,
    is_unclear,
  };
}

export function buildSummary(args: {
  email: ParsedEmail;
  body: string;
  topics: TopicHit[];
  status: "assigned" | "needs_triage" | "outage_redirect";
  categoryCode: CategoryCode | null;
}): string {
  const { email, body, topics, status, categoryCode } = args;
  const topicLabels = [...new Set(topics.flatMap((t) => t.labels))];
  // Prefer the email body only (not the subject line mashed into cleaned text)
  const summarySource = email.body?.trim() || body;
  const firstSentence = summarySource
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .find((s) => s.length > 12 && !/system notice/i.test(s));

  if (status === "needs_triage" && topicLabels.length >= 2) {
    return `Multi-topic request covering ${topicLabels.slice(0, 3).join(" and ")}. Flagged for manual triage instead of splitting.`;
  }
  if (status === "needs_triage" && /phish|spam|security/i.test(topicLabels.join(" "))) {
    return "Suspected phishing or security lure. Do not open links; escalate to security contact via triage.";
  }
  if (status === "needs_triage") {
    return firstSentence
      ? `Unclear support request: "${firstSentence.slice(0, 140)}${firstSentence.length > 140 ? "…" : ""}". Needs manual triage.`
      : "Unclear support request. Needs manual triage.";
  }
  if (categoryCode === "OUTAGE") {
    return "Customer reports a power outage / grid fault. Route with outage redirect template - no internal team.";
  }
  if (firstSentence) {
    return `${firstSentence.slice(0, 220)}${firstSentence.length > 220 ? "…" : ""}`;
  }
  return `Support request${email.subject ? ` (${email.subject})` : ""} classified as ${categoryCode}.`;
}
