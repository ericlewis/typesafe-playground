"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import {
  AlertTriangle,
  Check,
  Copy,
  Eye,
  EyeOff,
  Layers,
  Play,
  ShieldCheck,
  Sparkles,
  Tag,
  Terminal,
} from "lucide-react";
import { readApiKey } from "../lib/api-key";
import { recordLastTelemetry } from "../lib/herbModel";
import {
  assertUsageAvailable,
  recordUsage,
  usageContext,
} from "../lib/logUsageEntry";
import type { ProviderUsage } from "../types/usage";

export type SpanMode = "evidence" | "pii" | "ner" | "hallucination";

export type ExtractedSpan = {
  text: string;
  start: number;
  end: number;
  utf16_start?: number;
  utf16_end?: number;
  label: string;
  confidence: number;
  label_probabilities?: Record<string, number>;
};

export type SpanAnswerPayload = {
  type: "span";
  mode?: string;
  target?: string;
  target_char_len?: number;
  present_prob?: number;
  spans: ExtractedSpan[];
};

type SpanApiResponse = {
  model?: string;
  answers?: Record<string, SpanAnswerPayload>;
  usage?: { input_tokens?: number; output_tokens?: number };
  _serverTiming?: string | null;
  _playgroundUsage?: ProviderUsage & {
    model?: string | null;
    upstream?: string | null;
    upstreamMs?: number | null;
    cache?: string | null;
  };
  error?: string;
};

type SpanPreset = {
  id: string;
  title: string;
  badge: string;
  mode: SpanMode;
  parallel4?: boolean;
  targetKey: "document" | "claim";
  documentText: string;
  claimText?: string;
  instructions: string;
  labels: Record<string, string>;
  demoPresentProb: number;
  demoSpans: ExtractedSpan[];
};

const SPAN_PRESETS: SpanPreset[] = [
  {
    id: "evidence-audit",
    title: "Verbatim Evidence",
    badge: "0.912 F1 · 3.5ms",
    mode: "evidence",
    targetKey: "document",
    documentText:
      'Operator remarked: "Invoice INV-824 was approved on Oct 16." Ticket remains archived.',
    instructions:
      "Find the verbatim evidence answering when Invoice INV-824 was approved.",
    labels: {
      evidence: "Supporting factual evidence clause",
    },
    demoPresentProb: 0.9985,
    demoSpans: [
      {
        text: "Invoice INV-824 was approved on Oct 16",
        start: 20,
        end: 58,
        label: "evidence",
        confidence: 0.912,
      },
    ],
  },
  {
    id: "parallel-4mode",
    title: "All 4 Modes Parallel",
    badge: "1 API Call",
    mode: "evidence",
    parallel4: true,
    targetKey: "document",
    documentText:
      "Dr. Maya Lin (maya.lin@acme.io, SSN 123-45-6789) at Northwind Optics approved invoice INV-418 for $4,200 on Nov 28, 2026.",
    claimText:
      "Invoice INV-418 was rejected by John Doe for $9,000 via wire transfer.",
    instructions:
      "Find the verbatim evidence answering whether invoice INV-418 was approved and for what amount.",
    labels: {
      person: "Personal names",
      email: "Email addresses",
      ssn: "Social security numbers",
      organization: "Companies or organizations",
      invoice_id: "Invoice identifiers",
      money: "Monetary amounts",
    },
    demoPresentProb: 0.996,
    demoSpans: [
      {
        text: "approved invoice INV-418 for $4,200 on Nov 28, 2026",
        start: 69,
        end: 120,
        label: "evidence",
        confidence: 0.954,
      },
    ],
  },
  {
    id: "pii-ticket",
    title: "PII Redaction",
    badge: "1.000 F1",
    mode: "pii",
    targetKey: "document",
    documentText:
      "Customer Dr. Maya Lin (maya.lin@acme.io, phone 415-555-0198, SSN 123-45-6789) requested a refund on invoice INV-418 from 742 Evergreen Terrace.",
    instructions:
      "Locate personally identifiable information that must be redacted before logging or training.",
    labels: {
      person: "Personal names",
      email: "Email addresses",
      phone: "Phone numbers",
      ssn: "Social security or government ID numbers",
      address: "Street addresses",
    },
    demoPresentProb: 0.994,
    demoSpans: [
      { text: "Dr. Maya Lin", start: 9, end: 21, label: "person", confidence: 0.972 },
      { text: "maya.lin@acme.io", start: 23, end: 39, label: "email", confidence: 0.996 },
      { text: "415-555-0198", start: 47, end: 59, label: "phone", confidence: 0.985 },
      { text: "123-45-6789", start: 65, end: 76, label: "ssn", confidence: 0.993 },
      { text: "742 Evergreen Terrace", start: 121, end: 142, label: "address", confidence: 0.941 },
    ],
  },
  {
    id: "ner-finance",
    title: "Named Entities (NER)",
    badge: "0.867 F1",
    mode: "ner",
    targetKey: "document",
    documentText:
      "Northwind Logistics approved purchase order PO-9042 with Acme Robotics for $18,450 on December 1, 2026 in Austin, TX.",
    instructions:
      "Extract organizations, order identifiers, monetary amounts, dates, and locations.",
    labels: {
      organization: "Companies or organizations",
      order_id: "Purchase order or invoice IDs",
      money: "Currency amounts",
      date: "Calendar dates",
      location: "Cities or regions",
    },
    demoPresentProb: 0.986,
    demoSpans: [
      { text: "Northwind Logistics", start: 0, end: 19, label: "organization", confidence: 0.961 },
      { text: "PO-9042", start: 44, end: 51, label: "order_id", confidence: 0.948 },
      { text: "Acme Robotics", start: 57, end: 70, label: "organization", confidence: 0.955 },
      { text: "$18,450", start: 75, end: 82, label: "money", confidence: 0.979 },
      { text: "December 1, 2026", start: 86, end: 102, label: "date", confidence: 0.932 },
      { text: "Austin, TX", start: 106, end: 116, label: "location", confidence: 0.914 },
    ],
  },
  {
    id: "rag-hallucination",
    title: "Hallucination Audit",
    badge: "0.784 F1",
    mode: "hallucination",
    targetKey: "claim",
    documentText:
      "Source: Invoice INV-418 was approved by Elena Vance for $4,200 via ACH transfer on November 28, 2026.",
    claimText:
      "Invoice INV-418 was rejected by John Doe for $9,000 via wire transfer.",
    instructions:
      "Highlight exact spans in the claim that contradict or are unsupported by the source document.",
    labels: {
      hallucination: "Unsupported or contradictory phrases",
    },
    demoPresentProb: 0.952,
    demoSpans: [
      { text: "rejected by John Doe", start: 20, end: 40, label: "hallucination", confidence: 0.946 },
      { text: "$9,000", start: 45, end: 51, label: "hallucination", confidence: 0.968 },
      { text: "wire transfer", start: 56, end: 69, label: "hallucination", confidence: 0.891 },
    ],
  },
  {
    id: "clean-abstain",
    title: "Zero-Span Abstention",
    badge: "Clean Log",
    mode: "pii",
    targetKey: "document",
    documentText:
      "System health nominal across us-east4 workers. Cache hit ratio 98.4% over the last 15 minutes with zero customer payloads logged.",
    instructions:
      "Locate personally identifiable information that must be redacted before logging or training.",
    labels: {
      person: "Personal names",
      email: "Email addresses",
      phone: "Phone numbers",
      ssn: "Social security or government ID numbers",
    },
    demoPresentProb: 0.031,
    demoSpans: [],
  },
];

const MODE_THEME: Record<
  SpanMode,
  {
    label: string;
    bg: string;
    border: string;
    chipBg: string;
    chipText: string;
    wavy?: boolean;
  }
> = {
  evidence: {
    label: "EVIDENCE",
    bg: "color-mix(in srgb, var(--accent) 16%, transparent)",
    border: "var(--accent)",
    chipBg: "color-mix(in srgb, var(--accent) 20%, transparent)",
    chipText: "var(--accent)",
  },
  pii: {
    label: "PII",
    bg: "color-mix(in srgb, var(--brand-terracotta) 16%, transparent)",
    border: "var(--brand-terracotta)",
    chipBg: "color-mix(in srgb, var(--brand-terracotta) 20%, transparent)",
    chipText: "var(--brand-terracotta)",
  },
  ner: {
    label: "NER",
    bg: "rgba(47, 92, 145, 0.15)",
    border: "#2F5C91",
    chipBg: "rgba(47, 92, 145, 0.2)",
    chipText: "#2F5C91",
  },
  hallucination: {
    label: "HALLUCINATION",
    bg: "color-mix(in srgb, var(--error) 16%, transparent)",
    border: "var(--error)",
    chipBg: "color-mix(in srgb, var(--error) 20%, transparent)",
    chipText: "var(--error)",
    wavy: true,
  },
};

function parseServerTimingSummary(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const parts: string[] = [];
  for (const seg of raw.split(",")) {
    const trimmed = seg.trim();
    const m = /^([a-zA-Z0-9_-]+);dur=([0-9.]+)/.exec(trimmed);
    if (m) {
      parts.push(`${m[1]} ${Number(m[2]).toFixed(1)}ms`);
    }
  }
  return parts.length ? parts.join(" · ") : null;
}

export function SpanExtractionLab({
  endpoint = "/api/span",
  model = "herb-150m",
}: {
  endpoint?: string;
  model?: string;
}) {
  const [activePresetId, setActivePresetId] = useState<string>(SPAN_PRESETS[0].id);
  const [mode, setMode] = useState<SpanMode>(SPAN_PRESETS[0].mode);
  const [parallel4, setParallel4] = useState<boolean>(Boolean(SPAN_PRESETS[0].parallel4));
  const [targetKey, setTargetKey] = useState<"document" | "claim">(SPAN_PRESETS[0].targetKey);
  const [documentText, setDocumentText] = useState<string>(SPAN_PRESETS[0].documentText);
  const [claimText, setClaimText] = useState<string>(SPAN_PRESETS[0].claimText || "");
  const [instructions, setInstructions] = useState<string>(SPAN_PRESETS[0].instructions);
  const [labelsInput, setLabelsInput] = useState<string>(
    Object.keys(SPAN_PRESETS[0].labels).join(", "),
  );
  const [thresholdPct, setThresholdPct] = useState<number>(45);
  const [redactPii, setRedactPii] = useState<boolean>(false);
  const [hotIdx, setHotIdx] = useState<number | null>(null);

  const [running, setRunning] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [isDemoPreview, setIsDemoPreview] = useState<boolean>(false);
  const [result, setResult] = useState<SpanAnswerPayload | null>(null);
  const [parallelResults, setParallelResults] = useState<Partial<Record<SpanMode, SpanAnswerPayload>> | null>(null);
  const [rawJson, setRawJson] = useState<string>("");
  const [showRawJson, setShowRawJson] = useState<boolean>(false);
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [upstreamMs, setUpstreamMs] = useState<number | null>(null);
  const [serverTiming, setServerTiming] = useState<string | null>(null);
  const [inputTokens, setInputTokens] = useState<number | null>(null);
  const [servedModel, setServedModel] = useState<string>(model);
  const [copiedKey, setCopiedKey] = useState<"json" | "curl" | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => () => abortRef.current?.abort(), []);

  const clearStaleOutput = useCallback(() => {
    setResult(null);
    setParallelResults(null);
    setHotIdx(null);
    setIsDemoPreview(false);
    setError(null);
  }, []);

  const parsedLabels = useMemo(() => {
    const out: Record<string, string> = {};
    for (const raw of labelsInput.split(",")) {
      const k = raw.trim().toLowerCase().replace(/\s+/g, "_");
      if (k) out[k] = `Extract ${k.replace(/_/g, " ")} spans`;
    }
    return out;
  }, [labelsInput]);

  const targetText = targetKey === "claim" ? claimText : documentText;

  const requestBody = useMemo(() => {
    if (parallel4) {
      const hasClaim = Boolean(claimText.trim());
      const stateObj: Record<string, string> = hasClaim
        ? { source: documentText, claim: claimText }
        : { source: documentText };
      const questions: Record<string, unknown> = {
        evidence: {
          type: "span",
          mode: "evidence",
          target: "source",
          instructions:
            instructions.trim() ||
            "Find the verbatim evidence answering the question in the document.",
          threshold: 0.25,
          max_spans: 16,
        },
        pii: {
          type: "span",
          mode: "pii",
          target: "source",
          instructions: "Locate personally identifiable information for redaction.",
          labels: {
            person: "Personal names",
            email: "Email addresses",
            phone: "Phone numbers",
            ssn: "Social security numbers",
          },
          threshold: 0.25,
          max_spans: 16,
        },
        ner: {
          type: "span",
          mode: "ner",
          target: "source",
          instructions: "Extract organizations, identifiers, dates, and monetary amounts.",
          labels: {
            organization: "Organizations or companies",
            invoice_id: "Invoice or order identifiers",
            money: "Monetary amounts",
            date: "Calendar dates",
          },
          threshold: 0.25,
          max_spans: 16,
        },
      };
      if (hasClaim) {
        questions.hallucination = {
          type: "span",
          mode: "hallucination",
          target: "claim",
          instructions:
            "Highlight exact spans in the claim that contradict or are unsupported by the source.",
          threshold: 0.25,
          max_spans: 16,
        };
      }
      return { model, state: stateObj, questions };
    }

    const stateObj: Record<string, string> =
      targetKey === "claim"
        ? { source: documentText, claim: claimText }
        : { text: documentText };
    const effectiveTarget = targetKey === "claim" ? "claim" : "text";
    const qObj: Record<string, unknown> = {
      type: "span",
      mode,
      target: effectiveTarget,
      instructions: instructions.trim() || `Extract ${mode} spans.`,
      threshold: 0.25,
      max_spans: 32,
    };
    if (
      Object.keys(parsedLabels).length > 0 &&
      mode !== "hallucination" &&
      mode !== "evidence"
    ) {
      qObj.labels = parsedLabels;
    }
    return {
      model,
      state: stateObj,
      questions: {
        extracted_spans: qObj,
      },
    };
  }, [claimText, documentText, instructions, mode, model, parallel4, parsedLabels, targetKey]);

  const loadPreset = useCallback((preset: SpanPreset) => {
    abortRef.current?.abort();
    setRunning(false);
    setActivePresetId(preset.id);
    setMode(preset.mode);
    setParallel4(Boolean(preset.parallel4));
    setTargetKey(preset.targetKey);
    setDocumentText(preset.documentText);
    setClaimText(preset.claimText || "");
    setInstructions(preset.instructions);
    setLabelsInput(Object.keys(preset.labels).join(", "));
    setHotIdx(null);
    setError(null);
    setIsDemoPreview(false);
    setResult(null);
    setParallelResults(null);
    setInputTokens(null);
    setRawJson("");
  }, []);

  const loadDemoPreview = useCallback(() => {
    const preset =
      SPAN_PRESETS.find((p) => p.id === activePresetId) || SPAN_PRESETS[0];
    const demoPayload: SpanAnswerPayload = {
      type: "span",
      mode: preset.mode,
      target: preset.targetKey,
      target_char_len: Array.from(
        preset.targetKey === "claim"
          ? preset.claimText || ""
          : preset.documentText,
      ).length,
      present_prob: preset.demoPresentProb,
      spans: preset.demoSpans,
    };
    if (parallel4) {
      const evPreset = SPAN_PRESETS.find((p) => p.id === "parallel-4mode") || preset;
      const piiPreset = SPAN_PRESETS.find((p) => p.id === "pii-ticket");
      const nerPreset = SPAN_PRESETS.find((p) => p.id === "ner-finance");
      const halPreset = SPAN_PRESETS.find((p) => p.id === "rag-hallucination");
      const nextPar: Partial<Record<SpanMode, SpanAnswerPayload>> = {
        evidence: {
          type: "span",
          mode: "evidence",
          target: "source",
          target_char_len: Array.from(documentText).length,
          present_prob: evPreset.demoPresentProb,
          spans:
            activePresetId === "parallel-4mode"
              ? evPreset.demoSpans
              : preset.demoSpans,
        },
      };
      if (piiPreset && activePresetId === "parallel-4mode") {
        nextPar.pii = {
          type: "span",
          mode: "pii",
          target: "source",
          target_char_len: Array.from(documentText).length,
          present_prob: 0.994,
          spans: [
            { text: "Dr. Maya Lin", start: 0, end: 12, label: "person", confidence: 0.972 },
            { text: "maya.lin@acme.io", start: 14, end: 30, label: "email", confidence: 0.996 },
            { text: "123-45-6789", start: 36, end: 47, label: "ssn", confidence: 0.993 },
          ],
        };
      }
      if (nerPreset && activePresetId === "parallel-4mode") {
        nextPar.ner = {
          type: "span",
          mode: "ner",
          target: "source",
          target_char_len: Array.from(documentText).length,
          present_prob: 0.986,
          spans: [
            { text: "Northwind Optics", start: 52, end: 68, label: "organization", confidence: 0.961 },
            { text: "INV-418", start: 86, end: 93, label: "invoice_id", confidence: 0.948 },
            { text: "$4,200", start: 98, end: 104, label: "money", confidence: 0.979 },
          ],
        };
      }
      if (halPreset && claimText.trim()) {
        nextPar.hallucination = {
          type: "span",
          mode: "hallucination",
          target: "claim",
          target_char_len: Array.from(claimText).length,
          present_prob: halPreset.demoPresentProb,
          spans: halPreset.demoSpans,
        };
      }
      setParallelResults(nextPar);
      setResult(nextPar.evidence ?? null);
      setRawJson(
        JSON.stringify({ model, answers: nextPar, _preview: true }, null, 2),
      );
    } else {
      setParallelResults(null);
      setResult(demoPayload);
      setRawJson(
        JSON.stringify(
          { model, answers: { extracted_spans: demoPayload }, _preview: true },
          null,
          2,
        ),
      );
    }
    setIsDemoPreview(true);
    setError(null);
    setLatencyMs(null);
    setUpstreamMs(null);
    setServerTiming(null);
  }, [activePresetId, claimText, documentText, model, parallel4]);

  const runLive = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setRunning(true);
    setError(null);
    setIsDemoPreview(false);
    setHotIdx(null);
    const t0 = performance.now();
    const ctx = usageContext();
    try {
      const apiKey = readApiKey();
      assertUsageAvailable();
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (apiKey) headers["x-typesafe-api-key"] = apiKey;

      const resp = await fetch(endpoint, {
        method: "POST",
        headers,
        body: JSON.stringify(requestBody),
        signal: controller.signal,
      });
      const elapsed = Math.round(performance.now() - t0);
      if (controller.signal.aborted) return;
      setLatencyMs(elapsed);

      const data = (await resp.json().catch(() => ({}))) as SpanApiResponse;
      if (controller.signal.aborted) return;
      if (!resp.ok) {
        recordUsage(requestBody, data._playgroundUsage ?? null, "failed", endpoint, ctx, "span-extraction");
        const msg =
          data?.error ||
          `HTTP ${resp.status} from ${endpoint}. Endpoint may still be rolling out capabilities.span.`;
        throw new Error(msg);
      }

      const answers = data?.answers || {};
      if (parallel4) {
        const nextPar: Partial<Record<SpanMode, SpanAnswerPayload>> = {};
        for (const m of ["evidence", "pii", "ner", "hallucination"] as SpanMode[]) {
          const a = answers[m];
          if (a && a.type === "span") nextPar[m] = a;
        }
        if (!Object.keys(nextPar).length) {
          throw new Error("Response did not include typed 'span' answers.");
        }
        setParallelResults(nextPar);
        setResult(nextPar.evidence || Object.values(nextPar)[0] || null);
      } else {
        const ans =
          answers.extracted_spans ||
          (Object.values(answers)[0] ?? null);
        if (!ans || ans.type !== "span") {
          throw new Error("Response did not include a typed 'span' answer.");
        }
        setParallelResults(null);
        setResult(ans);
      }

      setServedModel(data.model || model);
      setUpstreamMs(data._playgroundUsage?.upstreamMs ?? null);
      setServerTiming(parseServerTimingSummary(data._serverTiming));
      const inTok = data.usage?.input_tokens ?? data._playgroundUsage?.inputTokens ?? null;
      setInputTokens(typeof inTok === "number" ? inTok : null);
      setRawJson(JSON.stringify(data, null, 2));

      recordLastTelemetry({
        model: data.model || model,
        upstream: data._playgroundUsage?.upstream ?? null,
        upstreamMs: data._playgroundUsage?.upstreamMs ?? null,
        cache: data._playgroundUsage?.cache ?? null,
      });
      recordUsage(requestBody, data._playgroundUsage ?? null, "success", endpoint, ctx, "span-extraction");
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") return;
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      if (abortRef.current === controller) {
        setRunning(false);
      }
    }
  }, [endpoint, model, parallel4, requestBody]);

  const filteredSpans = useMemo(() => {
    if (!result?.spans?.length) return [];
    const thresh = thresholdPct / 100;
    return result.spans
      .filter((s) => Number(s.confidence || 0) >= thresh)
      .slice()
      .sort((a, b) => a.start - b.start || b.confidence - a.confidence);
  }, [result, thresholdPct]);

  const renderedSegments = useMemo(() => {
    const chars = Array.from(targetText);
    const segs: Array<
      | { kind: "text"; text: string }
      | { kind: "span"; span: ExtractedSpan; idx: number; text: string }
    > = [];
    let cursor = 0;
    filteredSpans.forEach((sp, idx) => {
      const s = Math.max(cursor, Math.min(chars.length, sp.start));
      const e = Math.max(s, Math.min(chars.length, sp.end));
      if (s > cursor) {
        segs.push({ kind: "text", text: chars.slice(cursor, s).join("") });
      }
      if (e > s) {
        segs.push({
          kind: "span",
          span: sp,
          idx,
          text: chars.slice(s, e).join(""),
        });
        cursor = e;
      }
    });
    if (cursor < chars.length) {
      segs.push({ kind: "text", text: chars.slice(cursor).join("") });
    }
    return segs;
  }, [filteredSpans, targetText]);

  const copyText = useCallback(async (kind: "json" | "curl") => {
    const payload =
      kind === "json"
        ? rawJson || JSON.stringify(requestBody, null, 2)
        : `curl -sS https://herb.ericlewis.ai/v1/systemone \\\n  -H "Content-Type: application/json" \\\n  -d '${JSON.stringify(requestBody).replace(/'/g, "'\\''")}'`;
    try {
      await navigator.clipboard.writeText(payload);
      setCopiedKey(kind);
      setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      // Clipboard unavailable in headless contexts
    }
  }, [rawJson, requestBody]);

  const theme = MODE_THEME[mode];
  const cardStyle: CSSProperties = {
    background: "var(--panel)",
    border: "1px solid var(--line)",
    borderRadius: "14px",
    padding: "16px 18px",
  };

  return (
    <div style={{ display: "grid", gap: "16px" }}>
      {/* Top Preset & Mode Toolbar */}
      <div
        style={{
          ...cardStyle,
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "12px",
        }}
      >
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "8px" }}>
          <span
            style={{
              fontSize: "11px",
              fontWeight: 700,
              letterSpacing: "0.08em",
              textTransform: "uppercase",
              color: "var(--muted)",
              marginRight: "4px",
            }}
          >
            Samples
          </span>
          {SPAN_PRESETS.map((preset) => {
            const active = preset.id === activePresetId;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => loadPreset(preset)}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                  padding: "6px 11px",
                  borderRadius: "999px",
                  border: active
                    ? "1px solid var(--accent)"
                    : "1px solid var(--line)",
                  background: active ? "var(--accent-soft)" : "var(--soft)",
                  color: active ? "var(--accent)" : "var(--ink)",
                  fontSize: "12.5px",
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                <span>{preset.title}</span>
                <span
                  style={{
                    fontSize: "10.5px",
                    fontFamily: "var(--font-mono, ui-monospace, monospace)",
                    opacity: active ? 0.95 : 0.78,
                    padding: "1px 6px",
                    borderRadius: "999px",
                    background: active
                      ? "color-mix(in srgb, var(--accent) 16%, transparent)"
                      : "var(--panel)",
                  }}
                >
                  {preset.badge}
                </span>
              </button>
            );
          })}
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
          <button
            type="button"
            onClick={() => {
              abortRef.current?.abort();
              setRunning(false);
              setParallel4((v) => !v);
              clearStaleOutput();
            }}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              padding: "7px 12px",
              borderRadius: "999px",
              border: parallel4 ? "1px solid var(--accent)" : "1px solid var(--line)",
              background: parallel4 ? "var(--accent-soft)" : "var(--soft)",
              color: parallel4 ? "var(--accent)" : "var(--ink)",
              fontSize: "12px",
              fontWeight: 650,
              cursor: "pointer",
            }}
          >
            <Layers size={13} />
            <span>{parallel4 ? "4-Mode Parallel ON" : "All 4 Modes"}</span>
          </button>
          <button
            type="button"
            onClick={runLive}
            disabled={running || !documentText.trim() || (!parallel4 && mode === "hallucination" && !claimText.trim())}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "7px",
              padding: "8px 16px",
              borderRadius: "999px",
              border: "1px solid var(--accent)",
              background: running ? "var(--muted)" : "var(--accent)",
              color: "#ffffff",
              fontSize: "13px",
              fontWeight: 650,
              cursor: running ? "wait" : "pointer",
            }}
          >
            <Play size={14} />
            <span>
              {running
                ? "Extracting…"
                : parallel4
                  ? "Run All 4 Modes (<15ms)"
                  : `Run ${model} Span`}
            </span>
          </button>
          <button
            type="button"
            onClick={() => copyText("curl")}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "5px",
              padding: "7px 11px",
              borderRadius: "999px",
              border: "1px solid var(--line)",
              background: "var(--soft)",
              color: "var(--ink)",
              fontSize: "12px",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            {copiedKey === "curl" ? <Check size={13} /> : <Terminal size={13} />}
            <span>{copiedKey === "curl" ? "Copied" : "Copy curl"}</span>
          </button>
        </div>
      </div>

      {/* Main Split: Input Controls (Left) + Highlighted Stage & Rail (Right) */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 320px), 1fr))",
          gap: "16px",
          alignItems: "start",
        }}
      >
        {/* Left: Request Composer */}
        <div style={{ ...cardStyle, display: "grid", gap: "12px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <strong style={{ fontSize: "13.5px", color: "var(--ink)" }}>
              Input Text &amp; Span Mode
            </strong>
            <div style={{ display: "inline-flex", gap: "4px", flexWrap: "wrap" }}>
              {(["evidence", "pii", "ner", "hallucination"] as SpanMode[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    abortRef.current?.abort();
                    setRunning(false);
                    setParallel4(false);
                    setMode(m);
                    setTargetKey(m === "hallucination" ? "claim" : "document");
                    clearStaleOutput();
                  }}
                  style={{
                    padding: "3px 9px",
                    borderRadius: "6px",
                    border:
                      !parallel4 && mode === m
                        ? `1px solid ${MODE_THEME[m].border}`
                        : "1px solid var(--line)",
                    background: !parallel4 && mode === m ? MODE_THEME[m].bg : "transparent",
                    color: !parallel4 && mode === m ? MODE_THEME[m].chipText : "var(--muted)",
                    fontSize: "11px",
                    fontWeight: 700,
                    textTransform: "uppercase",
                    cursor: "pointer",
                  }}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          <label style={{ display: "grid", gap: "5px" }}>
            <span style={{ fontSize: "11.5px", fontWeight: 600, color: "var(--muted)" }}>
              {parallel4 || mode === "hallucination" ? "Source Document (ground truth)" : "Target Document"}
            </span>
            <textarea
              value={documentText}
              onChange={(e) => {
                setDocumentText(e.target.value);
                clearStaleOutput();
              }}
              rows={4}
              style={{
                width: "100%",
                padding: "10px 12px",
                borderRadius: "10px",
                border: "1px solid var(--line)",
                background: "var(--soft)",
                color: "var(--ink)",
                fontSize: "13px",
                lineHeight: 1.55,
                resize: "vertical",
              }}
            />
          </label>

          {(parallel4 || mode === "hallucination") && (
            <label style={{ display: "grid", gap: "5px" }}>
              <span style={{ fontSize: "11.5px", fontWeight: 600, color: "var(--error)" }}>
                Claim to Audit (target: &quot;claim&quot;)
              </span>
              <textarea
                value={claimText}
                onChange={(e) => {
                  setClaimText(e.target.value);
                  clearStaleOutput();
                }}
                placeholder="Paste a model claim to audit against the source document…"
                rows={3}
                style={{
                  width: "100%",
                  padding: "10px 12px",
                  borderRadius: "10px",
                  border: "1px solid color-mix(in srgb, var(--error) 40%, var(--line))",
                  background: "color-mix(in srgb, var(--error) 8%, var(--panel))",
                  color: "var(--ink)",
                  fontSize: "13px",
                  lineHeight: 1.55,
                  resize: "vertical",
                }}
              />
            </label>
          )}

          <label style={{ display: "grid", gap: "5px" }}>
            <span style={{ fontSize: "11.5px", fontWeight: 600, color: "var(--muted)" }}>
              Extraction Instructions
            </span>
            <input
              type="text"
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              style={{
                width: "100%",
                padding: "8px 11px",
                borderRadius: "8px",
                border: "1px solid var(--line)",
                background: "var(--soft)",
                color: "var(--ink)",
                fontSize: "12.5px",
              }}
            />
          </label>

          {!parallel4 && mode !== "hallucination" && mode !== "evidence" && (
            <label style={{ display: "grid", gap: "5px" }}>
              <span style={{ fontSize: "11.5px", fontWeight: 600, color: "var(--muted)" }}>
                Labels (comma-separated)
              </span>
              <input
                type="text"
                value={labelsInput}
                onChange={(e) => setLabelsInput(e.target.value)}
                placeholder="person, email, ssn, phone"
                style={{
                  width: "100%",
                  padding: "8px 11px",
                  borderRadius: "8px",
                  border: "1px solid var(--line)",
                  background: "var(--soft)",
                  color: "var(--ink)",
                  fontSize: "12.5px",
                  fontFamily: "var(--font-mono, ui-monospace, monospace)",
                }}
              />
            </label>
          )}
        </div>

        {/* Right: Highlighted Prose Stage & Offset Token Rail */}
        <div style={{ ...cardStyle, display: "grid", gap: "12px" }}>
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              justifyContent: "space-between",
              alignItems: "center",
              gap: "8px",
            }}
          >
            <div style={{ display: "inline-flex", alignItems: "center", gap: "8px" }}>
              <Sparkles size={15} style={{ color: "var(--accent)" }} />
              <strong style={{ fontSize: "13.5px", color: "var(--ink)" }}>
                Inline Span Highlights
              </strong>
              {result && (
                <span
                  style={{
                    fontSize: "11px",
                    fontWeight: 700,
                    padding: "2px 8px",
                    borderRadius: "999px",
                    background: isDemoPreview
                      ? "color-mix(in srgb, var(--brand-terracotta) 14%, transparent)"
                      : "var(--accent-soft)",
                    color: isDemoPreview ? "var(--brand-terracotta)" : "var(--accent)",
                  }}
                >
                  {isDemoPreview ? "Contract Preview" : `Live · ${servedModel}`}
                </span>
              )}
            </div>

            {/* Live Latency Pill */}
            <div style={{ display: "inline-flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
              {latencyMs !== null && (
                <span
                  style={{
                    fontSize: "11.5px",
                    fontFamily: "var(--font-mono, ui-monospace, monospace)",
                    padding: "3px 9px",
                    borderRadius: "999px",
                    background: "var(--accent-soft)",
                    border: "1px solid color-mix(in srgb, var(--accent) 30%, var(--line))",
                    color: "var(--accent)",
                    fontWeight: 600,
                  }}
                >
                  {latencyMs}ms e2e
                  {upstreamMs !== null ? ` · ${upstreamMs}ms up` : ""}
                  {serverTiming ? ` · ${serverTiming}` : ""}
                </span>
              )}
              {inputTokens !== null && (
                <span
                  style={{
                    fontSize: "11px",
                    fontFamily: "var(--font-mono, ui-monospace, monospace)",
                    padding: "3px 8px",
                    borderRadius: "999px",
                    background: "var(--soft)",
                    border: "1px solid var(--line)",
                    color: "var(--ink)",
                    fontWeight: 600,
                  }}
                >
                  {inputTokens} in tok · 0 out
                </span>
              )}
            </div>
          </div>

          {/* Threshold Slider + Redact PII Toggle */}
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              justifyContent: "space-between",
              alignItems: "center",
              gap: "10px",
              padding: "8px 11px",
              borderRadius: "10px",
              background: "var(--soft)",
              border: "1px solid var(--line)",
            }}
          >
            <label
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "8px",
                fontSize: "12px",
                color: "var(--muted)",
                fontWeight: 600,
              }}
            >
              <span>Confidence ≥</span>
              <input
                type="range"
                min={25}
                max={95}
                step={5}
                value={thresholdPct}
                onChange={(e) => setThresholdPct(Number(e.target.value))}
                style={{ width: "110px", accentColor: "var(--accent)" }}
              />
              <span
                style={{
                  fontFamily: "var(--font-mono, ui-monospace, monospace)",
                  color: "var(--accent)",
                  fontWeight: 700,
                  minWidth: "34px",
                }}
              >
                {thresholdPct}%
              </span>
            </label>

            {(parallel4 || mode === "pii") && (
              <button
                type="button"
                onClick={() => setRedactPii((v) => !v)}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                  padding: "4px 10px",
                  borderRadius: "999px",
                  border: redactPii
                    ? "1px solid var(--brand-terracotta)"
                    : "1px solid var(--line)",
                  background: redactPii
                    ? "color-mix(in srgb, var(--brand-terracotta) 14%, transparent)"
                    : "var(--panel)",
                  color: redactPii ? "var(--brand-terracotta)" : "var(--ink)",
                  fontSize: "11.5px",
                  fontWeight: 650,
                  cursor: "pointer",
                }}
              >
                {redactPii ? <EyeOff size={13} /> : <Eye size={13} />}
                <span>{redactPii ? "PII Redacted" : "Redact PII"}</span>
              </button>
            )}
          </div>

          {error && (
            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "8px",
                padding: "10px 12px",
                borderRadius: "10px",
                background: "color-mix(in srgb, var(--error) 12%, transparent)",
                border: "1px solid color-mix(in srgb, var(--error) 35%, transparent)",
                color: "var(--error)",
                fontSize: "12.5px",
              }}
            >
              <span style={{ display: "inline-flex", alignItems: "center", gap: "7px" }}>
                <AlertTriangle size={15} />
                <span>{error}</span>
              </span>
              <button
                type="button"
                onClick={loadDemoPreview}
                style={{
                  padding: "4px 10px",
                  borderRadius: "999px",
                  border: "1px solid var(--brand-terracotta)",
                  background: "var(--panel)",
                  color: "var(--brand-terracotta)",
                  fontSize: "11.5px",
                  fontWeight: 650,
                  cursor: "pointer",
                }}
              >
                Preview Contract Output
              </button>
            </div>
          )}

          {/* Highlighted Text Surface (Parallel 4-Mode Stack OR Single Mode) */}
          {parallel4 && parallelResults ? (
            <div style={{ display: "grid", gap: "10px" }}>
              {(["evidence", "pii", "ner", "hallucination"] as SpanMode[]).map((m) => {
                const ans = parallelResults[m];
                if (!ans) return null;
                const mt = MODE_THEME[m];
                const thresh = thresholdPct / 100;
                const spans = (ans.spans || [])
                  .filter((s) => Number(s.confidence || 0) >= thresh)
                  .slice()
                  .sort((a, b) => a.start - b.start || b.confidence - a.confidence);
                const srcStr = m === "hallucination" ? claimText : documentText;
                const chars = Array.from(srcStr);
                const segs: Array<
                  | { kind: "text"; text: string }
                  | { kind: "span"; span: ExtractedSpan; text: string }
                > = [];
                let cur = 0;
                for (const sp of spans) {
                  const s = Math.max(cur, Math.min(chars.length, sp.start));
                  const e = Math.max(s, Math.min(chars.length, sp.end));
                  if (s > cur) segs.push({ kind: "text", text: chars.slice(cur, s).join("") });
                  if (e > s) {
                    segs.push({ kind: "span", span: sp, text: chars.slice(s, e).join("") });
                    cur = e;
                  }
                }
                if (cur < chars.length) segs.push({ kind: "text", text: chars.slice(cur).join("") });
                return (
                  <div
                    key={m}
                    style={{
                      padding: "12px 14px",
                      borderRadius: "12px",
                      background: "var(--soft)",
                      border: `1px solid ${mt.border}`,
                      display: "grid",
                      gap: "8px",
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px" }}>
                      <span
                        style={{
                          fontSize: "11px",
                          fontWeight: 700,
                          padding: "2px 8px",
                          borderRadius: "999px",
                          background: mt.chipBg,
                          color: mt.chipText,
                          letterSpacing: "0.04em",
                        }}
                      >
                        {mt.label} · {spans.length} span{spans.length === 1 ? "" : "s"}
                      </span>
                      {typeof ans.present_prob === "number" && (
                        <span
                          style={{
                            fontSize: "11px",
                            fontFamily: "var(--font-mono, ui-monospace, monospace)",
                            color: "var(--muted)",
                          }}
                        >
                          present {(ans.present_prob * 100).toFixed(1)}%
                        </span>
                      )}
                    </div>
                    <div
                      style={{
                        fontSize: "13.5px",
                        lineHeight: 2.0,
                        color: "var(--ink)",
                        whiteSpace: "pre-wrap",
                        wordBreak: "break-word",
                      }}
                    >
                      {segs.map((seg, idx) =>
                        seg.kind === "text" ? (
                          <span key={idx}>{seg.text}</span>
                        ) : (
                          <mark
                            key={idx}
                            style={{
                              background: mt.bg,
                              borderBottom: mt.wavy
                                ? undefined
                                : `2px ${m === "pii" ? "dashed" : "solid"} ${mt.border}`,
                              textDecoration: mt.wavy ? `underline wavy ${mt.border}` : undefined,
                              textUnderlineOffset: mt.wavy ? "4px" : undefined,
                              borderRadius: "5px",
                              padding: "1px 5px 2px",
                              color: "inherit",
                            }}
                          >
                            <span
                              style={{
                                filter: redactPii && m === "pii" ? "blur(4.5px)" : undefined,
                                userSelect: redactPii && m === "pii" ? "none" : undefined,
                              }}
                            >
                              {seg.text}
                            </span>
                            <span
                              style={{
                                display: "inline-block",
                                marginLeft: "4px",
                                padding: "0 4px",
                                borderRadius: "4px",
                                background: mt.chipBg,
                                color: mt.chipText,
                                fontFamily: "var(--font-mono, ui-monospace, monospace)",
                                fontSize: "9.5px",
                                fontWeight: 700,
                                textTransform: "uppercase",
                              }}
                            >
                              {seg.span.label} {Math.round(Number(seg.span.confidence || 0) * 100)}%
                            </span>
                          </mark>
                        ),
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
          <div
            aria-label="Highlighted span extraction output"
            style={{
              padding: "14px 16px",
              borderRadius: "12px",
              background: "var(--soft)",
              border: "1px solid var(--line)",
              fontSize: "14px",
              lineHeight: 2.15,
              color: "var(--ink)",
              whiteSpace: "pre-wrap",
              wordBreak: "break-word",
            }}
          >
            {result ? (
              renderedSegments.map((seg, i) => {
                if (seg.kind === "text") return <span key={i}>{seg.text}</span>;
                const isHot = hotIdx === seg.idx;
                const pct = Math.round(Number(seg.span.confidence || 0) * 100);
                return (
                  <mark
                    key={i}
                    onMouseEnter={() => setHotIdx(seg.idx)}
                    onMouseLeave={() => setHotIdx(null)}
                    title={`${seg.span.label} [${seg.span.start}:${seg.span.end}] · ${pct}%`}
                    style={{
                      background: theme.bg,
                      borderBottom: theme.wavy
                        ? undefined
                        : `2px ${mode === "pii" ? "dashed" : "solid"} ${theme.border}`,
                      textDecoration: theme.wavy
                        ? `underline wavy ${theme.border}`
                        : undefined,
                      textUnderlineOffset: theme.wavy ? "4px" : undefined,
                      borderRadius: "5px",
                      padding: "2px 5px 3px",
                      color: "inherit",
                      boxShadow: isHot ? `0 0 0 2px ${theme.border}` : undefined,
                      cursor: "pointer",
                      transition: "box-shadow 0.14s ease",
                    }}
                  >
                    <span
                      style={{
                        filter:
                          redactPii && mode === "pii" ? "blur(4.5px)" : undefined,
                        userSelect: redactPii && mode === "pii" ? "none" : undefined,
                      }}
                    >
                      {seg.text}
                    </span>
                    <span
                      style={{
                        display: "inline-block",
                        marginLeft: "5px",
                        padding: "0 5px",
                        borderRadius: "4px",
                        background: theme.chipBg,
                        color: theme.chipText,
                        fontFamily: "var(--font-mono, ui-monospace, monospace)",
                        fontSize: "10px",
                        fontWeight: 700,
                        letterSpacing: "0.04em",
                        textTransform: "uppercase",
                        verticalAlign: "1px",
                        textDecoration: "none",
                      }}
                    >
                      {seg.span.label} {pct}%
                    </span>
                  </mark>
                );
              })
            ) : (
              <span style={{ color: "var(--muted)", fontSize: "13px" }}>
                Click <strong>Run {model} Span</strong> to extract live character-exact spans from{" "}
                <code>/v1/systemone</code>, or{" "}
                <button
                  type="button"
                  onClick={loadDemoPreview}
                  style={{
                    border: "none",
                    background: "none",
                    color: "var(--accent)",
                    fontWeight: 700,
                    textDecoration: "underline",
                    cursor: "pointer",
                    padding: 0,
                  }}
                >
                  preview sample highlights
                </button>
                .
              </span>
            )}
          </div>
          )}

          {/* Offset Token Rail */}
          {result && !parallelResults && (
            <div style={{ display: "grid", gap: "8px" }}>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  fontSize: "11.5px",
                  color: "var(--muted)",
                }}
              >
                <span style={{ display: "inline-flex", alignItems: "center", gap: "5px", fontWeight: 600 }}>
                  <Tag size={12} />
                  <span>
                    {filteredSpans.length} span{filteredSpans.length === 1 ? "" : "s"} ≥ {thresholdPct}%
                  </span>
                </span>
                {typeof result.present_prob === "number" && (
                  <span
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "5px",
                      fontFamily: "var(--font-mono, ui-monospace, monospace)",
                      fontWeight: 600,
                      color: filteredSpans.length ? "var(--accent)" : "var(--muted)",
                    }}
                  >
                    <ShieldCheck size={13} />
                    present_prob {(result.present_prob * 100).toFixed(1)}%
                  </span>
                )}
              </div>

              {filteredSpans.length > 0 ? (
                <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
                  {filteredSpans.map((sp, idx) => {
                    const isHot = hotIdx === idx;
                    return (
                      <button
                        key={`${sp.start}-${sp.end}-${idx}`}
                        type="button"
                        onMouseEnter={() => setHotIdx(idx)}
                        onMouseLeave={() => setHotIdx(null)}
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "6px",
                          padding: "5px 9px",
                          borderRadius: "8px",
                          border: isHot
                            ? `1px solid ${theme.border}`
                            : "1px solid var(--line)",
                          background: isHot ? theme.bg : "var(--soft)",
                          color: "var(--ink)",
                          fontFamily: "var(--font-mono, ui-monospace, monospace)",
                          fontSize: "11px",
                          cursor: "pointer",
                        }}
                      >
                        <strong style={{ color: theme.chipText, textTransform: "uppercase" }}>
                          {sp.label}
                        </strong>
                        <span>
                          [{sp.start}:{sp.end}]
                        </span>
                        <span>{Math.round(Number(sp.confidence || 0) * 100)}%</span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div style={{ fontSize: "12px", color: "var(--muted)" }}>
                  Calibrated zero-span abstention — no spans above {thresholdPct}% threshold.
                </div>
              )}
            </div>
          )}

          {/* Collapsible Raw JSON */}
          {rawJson && (
            <div style={{ display: "grid", gap: "6px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <button
                  type="button"
                  onClick={() => setShowRawJson((v) => !v)}
                  style={{
                    border: "none",
                    background: "none",
                    color: "var(--muted)",
                    fontSize: "11.5px",
                    fontWeight: 600,
                    cursor: "pointer",
                    padding: 0,
                  }}
                >
                  {showRawJson ? "▾ Hide Raw JSON" : "▸ Show Raw JSON"}
                </button>
                <button
                  type="button"
                  onClick={() => copyText("json")}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "4px",
                    border: "none",
                    background: "none",
                    color: "var(--accent)",
                    fontSize: "11.5px",
                    fontWeight: 600,
                    cursor: "pointer",
                    padding: 0,
                  }}
                >
                  {copiedKey === "json" ? <Check size={12} /> : <Copy size={12} />}
                  <span>{copiedKey === "json" ? "Copied" : "Copy JSON"}</span>
                </button>
              </div>
              {showRawJson && (
                <pre
                  style={{
                    margin: 0,
                    padding: "10px 12px",
                    borderRadius: "10px",
                    background: "var(--titlebar)",
                    color: "var(--titlebar-ink)",
                    fontSize: "11px",
                    lineHeight: 1.45,
                    overflowX: "auto",
                    maxHeight: "240px",
                  }}
                >
                  {rawJson}
                </pre>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
