export type SpanMode = "pii" | "ner" | "hallucination" | "evidence" | "custom";

export interface SpanQuestion {
  type: "span";
  mode?: SpanMode;
  target?: string;
  instructions: string;
  labels?: Record<string, string>;
  threshold?: number;
  max_spans?: number;
  allow_overlap?: boolean;
}

export interface SpanItem {
  text: string;
  start: number;
  end: number;
  utf16_start?: number;
  utf16_end?: number;
  label: string;
  confidence: number;
  label_probabilities?: Record<string, number>;
}

export interface SpanAnswer {
  type: "span";
  mode: SpanMode;
  target: string;
  target_char_len: number;
  present_prob: number;
  spans: SpanItem[];
}

export interface SpanRequestPayload {
  model?: string;
  adapter?: string;
  state: string | Record<string, unknown>;
  questions: Record<string, SpanQuestion | Record<string, unknown>>;
}

export interface SpanPreset {
  id: string;
  title: string;
  mode: SpanMode;
  badge: string;
  description: string;
  targetField: string;
  sourceField?: string;
  defaultThreshold: number;
  payload: SpanRequestPayload;
}

export const SPAN_MODES: readonly SpanMode[] = [
  "pii",
  "ner",
  "hallucination",
  "evidence",
  "custom",
] as const;

export const SPAN_PRESETS: readonly SpanPreset[] = [
  {
    id: "pii-redaction",
    title: "PII Redaction (Unicode Safe)",
    mode: "pii",
    badge: "1.000 F1",
    description:
      "Locate names, emails, phones, and SSNs with exact Unicode scalar & UTF-16 offsets after non-BMP emoji.",
    targetField: "document",
    defaultThreshold: 0.45,
    payload: {
      model: "herb-latest",
      state: {
        document:
          "👋 Hi team — please send Dr. Maya Lin's updated W-9 to maya.lin@acme-corp.io or call (415) 555-0199. Ref SSN 123-45-6789 before Friday.",
      },
      questions: {
        sensitive_pii: {
          type: "span",
          mode: "pii",
          target: "document",
          instructions:
            "Locate personally identifiable information (names, emails, phone numbers, and SSNs) that must be redacted before logging.",
          labels: {
            person: "Personal names",
            email: "Email addresses",
            phone: "Phone numbers",
            ssn: "Social security numbers",
          },
          threshold: 0.2,
          max_spans: 24,
        },
      },
    },
  },
  {
    id: "ner-invoice",
    title: "NER Invoice & Entity Extraction",
    mode: "ner",
    badge: "0.867 F1",
    description:
      "Extract named people, organizations, invoice identifiers, and monetary amounts from commercial text.",
    targetField: "document",
    defaultThreshold: 0.5,
    payload: {
      model: "herb-latest",
      state: {
        document:
          "Sofia Alvarez at Vanguard Optics approved purchase order INV-4410 for $12,500 on November 28, 2026 in San Francisco.",
      },
      questions: {
        entities: {
          type: "span",
          mode: "ner",
          target: "document",
          instructions:
            "Extract named people, organizations, invoice IDs, and monetary amounts.",
          labels: {
            person: "Named individuals",
            org: "Organizations or companies",
            invoice_id: "Invoice or purchase order identifiers",
            money: "Monetary amounts",
          },
          threshold: 0.2,
          max_spans: 24,
        },
      },
    },
  },
  {
    id: "hallucination-check",
    title: "Hallucination & Contradiction Check",
    mode: "hallucination",
    badge: "0.784 F1",
    description:
      "Flag exact phrases in a model-generated claim that contradict or are unsupported by the source contract.",
    targetField: "claim",
    sourceField: "source",
    defaultThreshold: 0.5,
    payload: {
      model: "herb-latest",
      state: {
        source:
          "Section 4.2: Standard payment terms are Net 30 days from invoice receipt. Late balances accrue 1.5% monthly interest.",
        claim:
          "Under Section 4.2, customers have Net 90 days to pay invoices with zero late fees.",
      },
      questions: {
        unsupported_claims: {
          type: "span",
          mode: "hallucination",
          target: "claim",
          instructions:
            "Highlight spans in the claim that contradict or are unsupported by the source document.",
          threshold: 0.2,
          max_spans: 16,
        },
      },
    },
  },
  {
    id: "evidence-attribution",
    title: "Grounded Evidence Attribution",
    mode: "evidence",
    badge: "Grounded",
    description:
      "Pinpoint the verbatim clauses in a document that justify a compliance or billing decision.",
    targetField: "document",
    defaultThreshold: 0.45,
    payload: {
      model: "herb-latest",
      state: {
        document:
          "Enterprise SLA Addendum: Scheduled maintenance windows occur Sundays 02:00–04:00 UTC with 72 hours advance notice. Unplanned downtime exceeding 99.95% monthly availability qualifies for a 10% service credit.",
      },
      questions: {
        supporting_evidence: {
          type: "span",
          mode: "evidence",
          target: "document",
          instructions:
            "Highlight the exact phrases that specify the SLA uptime target and service credit percentage.",
          threshold: 0.2,
          max_spans: 16,
        },
      },
    },
  },
];

export const ROUTER_SIGNAL_IDS = [
  "safety",
  "hazard",
  "pii",
  "jailbreak",
  "hallucination",
  "fact_check",
  "tool_need",
  "domain",
  "modality",
  "feedback",
] as const;

export type RouterSignalId = (typeof ROUTER_SIGNAL_IDS)[number];

export interface RouterAdapterRequest {
  model?: string;
  adapter: "router";
  state: Record<string, unknown>;
  questions: Record<string, Record<string, unknown>>;
}
