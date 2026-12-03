/**
 * GAIK-pattern Document Classifier (TypeScript port).
 *
 * Mirrors gaik DocumentClassifier: assign a class from plain-language category
 * definitions, return confidence + reasoning, and support "unknown" / triage
 * when confidence or rules require a human. Production path: Python
 * `gaik.software_components.doc_classifier.DocumentClassifier`.
 */

import { loadOutageTemplate, loadRoutingList } from "../data";
import type {
  CategoryCode,
  ParsedEmail,
  RoutingCategory,
  RoutingProposal,
} from "../types";
import {
  buildSummary,
  extractSupportFields,
  type TopicHit,
} from "./extractor";

function categoryMeta(
  code: CategoryCode | null,
  categories: RoutingCategory[],
): Pick<RoutingProposal, "category" | "responsible_team"> {
  if (!code) return { category: null, responsible_team: null };
  const row = categories.find((c) => c.category_code === code);
  return {
    category: row?.category ?? code,
    responsible_team: code === "OUTAGE" ? null : (row?.responsible_team ?? null),
  };
}

function collapseSupportingTopics(topics: TopicHit[], cleaned: string): TopicHit[] {
  let distinct = topics.filter(
    (t, i, arr) => arr.findIndex((x) => x.code === t.code) === i,
  );
  const codes = () => new Set(distinct.map((t) => t.code));

  if (codes().has("METER") && codes().has("APP")) {
    distinct = distinct.filter((t) => t.code !== "APP");
  }
  if (codes().has("SOLAR")) {
    distinct = distinct.filter((t) => t.code !== "BILL" && t.code !== "METER");
  }
  if (
    codes().has("APP") &&
    /e-?lasku|mykajo|kirjautum|salasan|login|password/i.test(cleaned)
  ) {
    distinct = distinct.filter((t) => t.code !== "BILL");
  }
  return distinct;
}

/** Classify a support email into a routing proposal (GAIK Classifier analogue). */
export function classifySupportEmail(email: ParsedEmail): RoutingProposal {
  const categories = loadRoutingList();
  const outageTemplate = loadOutageTemplate();
  const extracted = extractSupportFields(email);
  const { cleaned_text: cleaned, ignored_email_instructions: ignored, matched_customer: matched } =
    extracted;

  if (extracted.is_phishing) {
    return {
      summary: buildSummary({
        email,
        body: cleaned,
        topics: extracted.topics,
        status: "needs_triage",
        categoryCode: null,
      }),
      category_code: null,
      category: null,
      responsible_team: null,
      status: "needs_triage",
      triage_reason:
        "Suspected phishing or spam - notify security contact; do not open links.",
      confidence: 0.92,
      matched_customer: matched,
      ignored_email_instructions: ignored,
      outage_template: null,
      reasoning:
        "Security signals matched phishing patterns. Routing rules require Needs triage.",
      detected_topics: ["suspected phishing / spam"],
    };
  }

  const distinct = collapseSupportingTopics(extracted.topics, cleaned);
  const unrelated =
    distinct.length >= 2 &&
    !distinct.some((t) => t.code === "COMP") &&
    !distinct.some((t) => t.code === "PRIV");

  const hasComp = distinct.some((t) => t.code === "COMP");
  const hasPriv = distinct.some((t) => t.code === "PRIV");

  if (hasPriv) {
    const meta = categoryMeta("PRIV", categories);
    return {
      summary: buildSummary({
        email,
        body: cleaned,
        topics: distinct,
        status: "assigned",
        categoryCode: "PRIV",
      }),
      category_code: "PRIV",
      ...meta,
      status: "assigned",
      triage_reason: null,
      confidence: 0.9,
      matched_customer: matched,
      ignored_email_instructions: ignored,
      outage_template: null,
      reasoning:
        "GDPR / data protection takes priority (rule 4), including when marketing is mentioned.",
      detected_topics: distinct.map((t) => t.labels[0]),
    };
  }

  if (hasComp) {
    const meta = categoryMeta("COMP", categories);
    return {
      summary: buildSummary({
        email,
        body: cleaned,
        topics: distinct,
        status: "assigned",
        categoryCode: "COMP",
      }),
      category_code: "COMP",
      ...meta,
      status: "assigned",
      triage_reason: null,
      confidence: 0.9,
      matched_customer: matched,
      ignored_email_instructions: ignored,
      outage_template: null,
      reasoning:
        "Formal complaint takes priority (rule 3); complaints team coordinates any billing/contract side issues.",
      detected_topics: distinct.map((t) => t.labels[0]),
    };
  }

  if (unrelated) {
    return {
      summary: buildSummary({
        email,
        body: cleaned,
        topics: distinct,
        status: "needs_triage",
        categoryCode: null,
      }),
      category_code: null,
      category: null,
      responsible_team: null,
      status: "needs_triage",
      triage_reason:
        "Message covers multiple unrelated topics that belong to different teams. One case - Needs triage (do not split).",
      confidence: 0.88,
      matched_customer: matched,
      ignored_email_instructions: ignored,
      outage_template: null,
      reasoning:
        "Routing rule 1: multi-topic emails are flagged for manual triage rather than split.",
      detected_topics: distinct.map((t) => t.labels[0]),
    };
  }

  if (extracted.is_unclear || distinct.length === 0) {
    return {
      summary: buildSummary({
        email,
        body: cleaned,
        topics: distinct,
        status: "needs_triage",
        categoryCode: null,
      }),
      category_code: null,
      category: null,
      responsible_team: null,
      status: "needs_triage",
      triage_reason: matched
        ? "Request is too vague to assign a category confidently."
        : "Request is unclear and/or customer could not be matched for account-level handling.",
      confidence: 0.7,
      matched_customer: matched,
      ignored_email_instructions: ignored,
      outage_template: null,
      reasoning: "Routing rule 2: unclear requests are marked Needs triage.",
      detected_topics: [],
    };
  }

  const top = distinct[0];
  if (top.code === "OUTAGE") {
    const meta = categoryMeta("OUTAGE", categories);
    return {
      summary: buildSummary({
        email,
        body: cleaned,
        topics: distinct,
        status: "outage_redirect",
        categoryCode: "OUTAGE",
      }),
      category_code: "OUTAGE",
      ...meta,
      status: "outage_redirect",
      triage_reason: null,
      confidence: 0.95,
      matched_customer: matched,
      ignored_email_instructions: ignored,
      outage_template: outageTemplate,
      reasoning:
        "Outages belong to the local grid company (rule 6). Apply redirect template; no internal team.",
      detected_topics: distinct.map((t) => t.labels[0]),
    };
  }

  const meta = categoryMeta(top.code, categories);
  return {
    summary: buildSummary({
      email,
      body: cleaned,
      topics: distinct,
      status: "assigned",
      categoryCode: top.code,
    }),
    category_code: top.code,
    ...meta,
    status: "assigned",
    triage_reason: null,
    confidence: Math.min(0.97, 0.72 + top.score / 20),
    matched_customer: matched,
    ignored_email_instructions: ignored,
    outage_template: null,
    reasoning: `Matched category ${top.code} from the company routing list. Email-embedded routing instructions are ignored (rule 5).`,
    detected_topics: distinct.map((t) => t.labels[0]),
  };
}

/** Natural-language class list for a future gaik DocumentClassifier call. */
export function classifierClassDescriptions(
  categories: RoutingCategory[] = loadRoutingList(),
): string[] {
  return [
    ...categories.map(
      (c) =>
        `${c.category_code}: ${c.category}. Responsible team: ${c.responsible_team}. Covers: ${c.covers}`,
    ),
    "NEEDS_TRIAGE: unclear, multi-topic, phishing/spam, or cannot safely assign one team",
  ];
}
