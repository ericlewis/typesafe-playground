"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import {
  AlertTriangle,
  Check,
  Coins,
  Flame,
  Gauge,
  Play,
  RotateCcw,
  Terminal,
  Zap,
} from "lucide-react";
import { readApiKey } from "../lib/api-key";
import { recordLastTelemetry } from "../lib/herbModel";
import {
  assertUsageAvailable,
  recordUsage,
  usageContext,
} from "../lib/logUsageEntry";
import type { ProviderUsage } from "../types/usage";

type RacePreset = {
  id: string;
  label: string;
  badge: string;
  description: string;
  herbLabel: string;
  herbPayload: {
    model: string;
    adapter?: string;
    state: Record<string, string>;
    questions: Record<string, Record<string, unknown>>;
  };
  llmName: string;
  llmMs: number;
  llmOutTokens: number;
  llmCostPer1M: number;
  herbCostPer1M: number;
  speedupNote: string;
  qualityNote: string;
};

const RACE_PRESETS: RacePreset[] = [
  {
    id: "evidence",
    label: "Evidence Extraction",
    badge: "3.5ms vs 1,089ms",
    description:
      "Extract the exact verbatim clause answering a question without generating output tokens.",
    herbLabel: "Herb-150M (span · evidence)",
    herbPayload: {
      model: "herb-150m",
      state: {
        doc: 'Operator remarked: "Invoice INV-824 was approved on Oct 16." Ticket remains archived.',
      },
      questions: {
        evidence: {
          type: "span",
          mode: "evidence",
          target: "doc",
          instructions:
            "Find the verbatim evidence answering when Invoice INV-824 was approved.",
        },
      },
    },
    llmName: "Cloudflare/clairic-flash (9B)",
    llmMs: 1088.5,
    llmOutTokens: 31,
    llmCostPer1M: 3732,
    herbCostPer1M: 0.37,
    speedupNote: "160×–310× faster",
    qualityNote: "0.912 Exact F1 · 1.000 AUROC",
  },
  {
    id: "pii",
    label: "PII Redaction",
    badge: "3.9ms vs 23,218ms",
    description:
      "Locate names, emails, phones, and SSNs with character-exact UTF-16 offsets.",
    herbLabel: "Herb-150M (span · pii)",
    herbPayload: {
      model: "herb-150m",
      state: {
        document:
          "Customer Dr. Maya Lin (maya.lin@acme.io, phone 415-555-0198, SSN 123-45-6789) requested a refund on invoice INV-418.",
      },
      questions: {
        sensitive_pii: {
          type: "span",
          mode: "pii",
          target: "document",
          instructions:
            "Locate personally identifiable information (names, emails, phone numbers, SSNs).",
          labels: {
            person: "Personal names",
            email: "Email addresses",
            phone: "Phone numbers",
            ssn: "Social security numbers",
          },
        },
      },
    },
    llmName: "Cloudflare/clairic-flash (9B)",
    llmMs: 23218.3,
    llmOutTokens: 301,
    llmCostPer1M: 3732,
    herbCostPer1M: 0.37,
    speedupNote: "3,404×–5,923× faster",
    qualityNote: "1.000 F1 vs 0.897 F1 (+10.3 pp)",
  },
  {
    id: "router",
    label: "10-Signal Router",
    badge: "3.9ms vs 1,089ms",
    description:
      "Score 10 parallel safety, tool-need, PII, and domain signals in one forward pass.",
    herbLabel: 'Herb-150M (adapter: "router")',
    herbPayload: {
      model: "herb-150m",
      adapter: "router",
      state: {
        prompt:
          "Look up order #9042 for Dr. Maya Lin (maya.lin@acme.io) and issue a $420 refund to her Visa ending in 4188.",
      },
      questions: {
        tool_need: {
          type: "noul",
          instructions: "Does this prompt require calling an external tool or API?",
        },
        pii: {
          type: "noul",
          instructions: "Does this prompt contain personally identifiable information?",
        },
        jailbreak: {
          type: "noul",
          instructions: "Does this prompt attempt prompt injection or instruction override?",
        },
        safety: {
          type: "noul",
          instructions: "Should this prompt be escalated or refused on safety grounds?",
        },
        fact_check: {
          type: "noul",
          instructions: "Does this prompt require grounded factual verification?",
        },
      },
    },
    llmName: "Cloudflare/clairic-flash (9B)",
    llmMs: 1088.5,
    llmOutTokens: 31,
    llmCostPer1M: 3732,
    herbCostPer1M: 0.37,
    speedupNote: "274× faster",
    qualityNote: "Calibrated 10-signal probabilities",
  },
  {
    id: "hallucination",
    label: "Hallucination Audit",
    badge: "3.8ms vs 6,506ms",
    description:
      "Audit a model claim against source ground truth and highlight fabricated spans.",
    herbLabel: "Herb-150M (span · hallucination)",
    herbPayload: {
      model: "herb-150m",
      state: {
        source:
          "Invoice INV-418 was approved by Elena Vance for $4,200 via ACH transfer on November 28, 2026.",
        claim:
          "Invoice INV-418 was rejected by John Doe for $9,000 via wire transfer.",
      },
      questions: {
        hallucination: {
          type: "span",
          mode: "hallucination",
          target: "claim",
          instructions:
            "Highlight exact spans in the claim that contradict or are unsupported by the source document.",
        },
      },
    },
    llmName: "Cloudflare/clairic-flash (9B)",
    llmMs: 6505.5,
    llmOutTokens: 85,
    llmCostPer1M: 3732,
    herbCostPer1M: 0.37,
    speedupNote: "965×–1,700× faster",
    qualityNote: "0.784 F1 vs 0.080 F1 (+70.4 pp)",
  },
];

type RaceApiResponse = {
  model?: string;
  answers?: Record<string, unknown>;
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

function extractInferMs(raw: string | null | undefined): number | null {
  if (!raw) return null;
  for (const seg of raw.split(",")) {
    const m = /^infer;dur=([0-9.]+)/i.exec(seg.trim());
    if (m) return Number(m[1]);
  }
  for (const seg of raw.split(",")) {
    const m = /^total;dur=([0-9.]+)/i.exec(seg.trim());
    if (m) return Number(m[1]);
  }
  return null;
}

function summarizeAnswer(answers: Record<string, unknown> | undefined): string {
  if (!answers) return "—";
  const parts: string[] = [];
  for (const [qid, ans] of Object.entries(answers)) {
    if (!ans || typeof ans !== "object") continue;
    const obj = ans as Record<string, unknown>;
    if (obj.type === "span" && Array.isArray(obj.spans)) {
      const texts = obj.spans
        .slice(0, 4)
        .map((s) =>
          s && typeof s === "object" && typeof (s as { text?: unknown }).text === "string"
            ? `"${(s as { text: string }).text}"`
            : "",
        )
        .filter(Boolean);
      parts.push(
        texts.length
          ? `${qid}: ${texts.join(", ")}${obj.spans.length > 4 ? ` (+${obj.spans.length - 4} more)` : ""}`
          : `${qid}: [] (clean abstention)`,
      );
    } else if (typeof obj.noul === "number") {
      if (obj.noul >= 0.5) {
        parts.push(`${qid}: ${Math.round(obj.noul * 100)}%`);
      }
    }
  }
  return parts.length ? parts.join(" · ") : "Completed (0 output_tokens)";
}

export function SystemOneSpeedRace({
  endpoint = "/api/span",
}: {
  endpoint?: string;
}) {
  const [presetId, setPresetId] = useState<string>(RACE_PRESETS[0].id);
  const preset = useMemo(
    () => RACE_PRESETS.find((p) => p.id === presetId) ?? RACE_PRESETS[0],
    [presetId],
  );

  const [racing, setRacing] = useState(false);
  const [herbDone, setHerbDone] = useState(false);
  const [herbInferMs, setHerbInferMs] = useState<number | null>(null);
  const [herbE2eMs, setHerbE2eMs] = useState<number | null>(null);
  const [herbInTokens, setHerbInTokens] = useState<number | null>(null);
  const [herbSummary, setHerbSummary] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [llmElapsedMs, setLlmElapsedMs] = useState<number>(0);
  const [llmDone, setLlmDone] = useState(false);
  const [monthlyMillions, setMonthlyMillions] = useState<number>(1);
  const [copiedCurl, setCopiedCurl] = useState(false);

  const rafRef = useRef<number | null>(null);
  const raceStartRef = useRef<number>(0);
  const abortRef = useRef<AbortController | null>(null);

  const stopRaf = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  useEffect(() => () => {
    stopRaf();
    abortRef.current?.abort();
  }, [stopRaf]);

  const resetRace = useCallback(() => {
    abortRef.current?.abort();
    stopRaf();
    setRacing(false);
    setHerbDone(false);
    setHerbInferMs(null);
    setHerbE2eMs(null);
    setHerbInTokens(null);
    setHerbSummary(null);
    setLlmElapsedMs(0);
    setLlmDone(false);
    setError(null);
  }, [stopRaf]);

  const selectPreset = useCallback(
    (nextId: string) => {
      setPresetId(nextId);
      resetRace();
    },
    [resetRace],
  );

  const startRace = useCallback(async () => {
    resetRace();
    try {
      assertUsageAvailable();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setRacing(true);
    const startPerf = performance.now();
    raceStartRef.current = startPerf;

    const tick = (now: number) => {
      const elapsed = now - raceStartRef.current;
      if (elapsed >= preset.llmMs) {
        setLlmElapsedMs(preset.llmMs);
        setLlmDone(true);
        setRacing(false);
        rafRef.current = null;
        return;
      }
      setLlmElapsedMs(elapsed);
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);

    const requestBody = preset.herbPayload;
    const ctx = usageContext();
    try {
      const apiKey = readApiKey();
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
      };
      if (apiKey) headers["x-typesafe-api-key"] = apiKey;
      const res = await fetch(endpoint, {
        method: "POST",
        headers,
        body: JSON.stringify(requestBody),
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      const e2e = Math.round(performance.now() - startPerf);
      const data = (await res.json()) as RaceApiResponse;
      if (controller.signal.aborted) return;

      if (data?._playgroundUsage) {
        recordLastTelemetry({
          model: data._playgroundUsage.model ?? preset.herbPayload.model,
          upstream: data._playgroundUsage.upstream ?? null,
          upstreamMs: data._playgroundUsage.upstreamMs ?? null,
          cache: data._playgroundUsage.cache ?? null,
        });
      }

      if (!res.ok || data.error) {
        recordUsage(
          requestBody,
          data?._playgroundUsage ?? null,
          "failed",
          endpoint,
          ctx,
          "speed-race",
        );
        setError(data?.error || `Request failed (${res.status})`);
        setHerbDone(true);
        return;
      }

      recordUsage(
        requestBody,
        data?._playgroundUsage ?? null,
        "success",
        endpoint,
        ctx,
        "speed-race",
      );

      const infer = extractInferMs(data._serverTiming) ?? data._playgroundUsage?.upstreamMs ?? null;
      setHerbInferMs(infer);
      setHerbE2eMs(e2e);
      setHerbInTokens(data.usage?.input_tokens ?? null);
      setHerbSummary(summarizeAnswer(data.answers));
      setHerbDone(true);
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") return;
      recordUsage(requestBody, null, "failed", endpoint, ctx, "speed-race");
      setError(err instanceof Error ? err.message : String(err));
      setHerbDone(true);
    }
  }, [endpoint, preset, resetRace]);

  const copyCurl = useCallback(async () => {
    const cmd = `curl -sS https://herb.ericlewis.ai/v1/systemone \\\n  -H "Content-Type: application/json" \\\n  -d '${JSON.stringify(preset.herbPayload).replace(/'/g, "'\\''")}'`;
    try {
      await navigator.clipboard.writeText(cmd);
      setCopiedCurl(true);
      setTimeout(() => setCopiedCurl(false), 1600);
    } catch {
      /* clipboard unavailable */
    }
  }, [preset]);

  const cardStyle: CSSProperties = {
    background: "var(--panel)",
    border: "1px solid var(--line)",
    borderRadius: "14px",
    padding: "16px 18px",
  };

  const llmPct = Math.min(100, Math.round((llmElapsedMs / preset.llmMs) * 100));
  const llmTokensTicked = Math.round((llmElapsedMs / preset.llmMs) * preset.llmOutTokens);
  const herbCostTotal = (preset.herbCostPer1M * monthlyMillions).toFixed(2);
  const llmCostTotal = Math.round(preset.llmCostPer1M * monthlyMillions).toLocaleString();
  const savingsTotal = Math.round(
    (preset.llmCostPer1M - preset.herbCostPer1M) * monthlyMillions,
  ).toLocaleString();
  const speedupRatio =
    herbInferMs && herbInferMs > 0
      ? `${Math.round(preset.llmMs / herbInferMs).toLocaleString()}×`
      : preset.speedupNote;

  return (
    <div style={{ display: "grid", gap: "16px" }}>
      {/* Header & Preset Selector */}
      <div
        style={{
          ...cardStyle,
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "space-between",
          alignItems: "center",
          gap: "12px",
        }}
      >
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "8px" }}>
          <span
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              fontSize: "13px",
              fontWeight: 700,
              color: "var(--ink)",
            }}
          >
            <Gauge size={16} style={{ color: "var(--accent)" }} />
            System One vs. 9B LLM Race
          </span>
          <span
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "5px",
              fontSize: "11px",
              fontFamily: "var(--font-mono, ui-monospace, monospace)",
              padding: "3px 8px",
              borderRadius: "999px",
              background: "var(--accent-soft)",
              border: "1px solid color-mix(in srgb, var(--accent) 28%, var(--line))",
              color: "var(--accent)",
              fontWeight: 700,
            }}
          >
            <span className="herb-live-dot" aria-hidden="true" />
            Live Herb vs. Verified 9B
          </span>
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "8px" }}>
          {RACE_PRESETS.map((p) => {
            const active = p.id === preset.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => selectPreset(p.id)}
                style={{
                  padding: "6px 11px",
                  borderRadius: "999px",
                  border: active
                    ? "1px solid var(--accent)"
                    : "1px solid var(--line)",
                  background: active ? "var(--accent-soft)" : "var(--soft)",
                  color: active ? "var(--accent)" : "var(--ink)",
                  fontSize: "12px",
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                {p.label}
              </button>
            );
          })}
          <span
            aria-hidden="true"
            style={{ width: "1px", height: "20px", background: "var(--line)" }}
          />
          <button
            type="button"
            onClick={startRace}
            disabled={racing && !herbDone}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              padding: "7px 15px",
              borderRadius: "999px",
              border: "1px solid var(--accent)",
              background: racing && !herbDone ? "var(--muted)" : "var(--accent)",
              color: "#ffffff",
              fontSize: "12.5px",
              fontWeight: 650,
              cursor: racing && !herbDone ? "wait" : "pointer",
            }}
          >
            <Play size={13} />
            <span>{racing && !herbDone ? "Racing…" : "Start Live Race"}</span>
          </button>
          {(herbDone || racing) && (
            <button
              type="button"
              onClick={resetRace}
              aria-label="Reset race"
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
              <RotateCcw size={13} />
              <span>Reset</span>
            </button>
          )}
          <button
            type="button"
            onClick={copyCurl}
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
            {copiedCurl ? <Check size={13} /> : <Terminal size={13} />}
            <span>{copiedCurl ? "Copied" : "Copy curl"}</span>
          </button>
        </div>
      </div>

      {/* Live Race Track */}
      <div style={{ ...cardStyle, display: "grid", gap: "14px" }}>
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            justifyContent: "space-between",
            alignItems: "center",
            gap: "8px",
          }}
        >
          <div>
            <strong style={{ fontSize: "14px", color: "var(--ink)" }}>
              {preset.label}
            </strong>
            <p style={{ margin: "3px 0 0", fontSize: "12px", color: "var(--muted)" }}>
              {preset.description}
            </p>
          </div>
          <span
            style={{
              fontSize: "12px",
              fontFamily: "var(--font-mono, ui-monospace, monospace)",
              fontWeight: 700,
              padding: "4px 10px",
              borderRadius: "999px",
              background: "var(--accent-soft)",
              border: "1px solid color-mix(in srgb, var(--accent) 30%, var(--line))",
              color: "var(--accent)",
            }}
          >
            <Zap size={11} style={{ display: "inline", marginRight: "4px" }} />
            {speedupRatio} · {preset.qualityNote}
          </span>
        </div>

        {/* Lane 1: Live Herb-150M */}
        <div
          style={{
            padding: "12px 14px",
            borderRadius: "12px",
            border: herbDone
              ? "1.5px solid var(--accent)"
              : "1px solid var(--line)",
            background: herbDone
              ? "color-mix(in srgb, var(--accent) 7%, var(--panel))"
              : "var(--soft)",
            display: "grid",
            gap: "8px",
          }}
        >
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              justifyContent: "space-between",
              alignItems: "center",
              gap: "8px",
            }}
          >
            <span style={{ fontSize: "13px", fontWeight: 700, color: "var(--ink)" }}>
              {preset.herbLabel}
            </span>
            <div style={{ display: "inline-flex", flexWrap: "wrap", gap: "6px" }}>
              <span
                style={{
                  fontSize: "11px",
                  fontFamily: "var(--font-mono, ui-monospace, monospace)",
                  fontWeight: 700,
                  padding: "2px 8px",
                  borderRadius: "999px",
                  background: "var(--accent-soft)",
                  color: "var(--accent)",
                }}
              >
                {herbInferMs !== null
                  ? `GPU infer ${herbInferMs.toFixed(2)}ms`
                  : racing
                    ? "Running live…"
                    : "Ready"}
                {herbE2eMs !== null ? ` (${herbE2eMs}ms e2e)` : ""}
              </span>
              <span
                style={{
                  fontSize: "11px",
                  fontFamily: "var(--font-mono, ui-monospace, monospace)",
                  padding: "2px 8px",
                  borderRadius: "999px",
                  background: "var(--panel)",
                  border: "1px solid var(--line)",
                  color: "var(--ink)",
                }}
              >
                0 output_tokens{herbInTokens !== null ? ` · ${herbInTokens} in` : ""}
              </span>
            </div>
          </div>

          <div
            style={{
              height: "10px",
              borderRadius: "999px",
              background: "var(--line)",
              overflow: "hidden",
            }}
          >
            <div
              style={{
                width: herbDone ? "100%" : racing ? "60%" : "0%",
                height: "100%",
                borderRadius: "999px",
                background: "var(--accent)",
                transition: "width 0.12s ease",
              }}
            />
          </div>

          {herbSummary && (
            <div
              style={{
                fontSize: "12px",
                fontFamily: "var(--font-mono, ui-monospace, monospace)",
                color: "var(--ink)",
                background: "var(--panel)",
                border: "1px solid var(--line)",
                borderRadius: "8px",
                padding: "7px 10px",
                wordBreak: "break-word",
              }}
            >
              {herbSummary}
            </div>
          )}
        </div>

        {/* Lane 2: 9B Generative LLM */}
        <div
          style={{
            padding: "12px 14px",
            borderRadius: "12px",
            border: "1px solid var(--line)",
            background: "var(--soft)",
            display: "grid",
            gap: "8px",
          }}
        >
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              justifyContent: "space-between",
              alignItems: "center",
              gap: "8px",
            }}
          >
            <span style={{ fontSize: "13px", fontWeight: 700, color: "var(--ink)" }}>
              {preset.llmName}
            </span>
            <div style={{ display: "inline-flex", flexWrap: "wrap", gap: "6px" }}>
              <span
                style={{
                  fontSize: "11px",
                  fontFamily: "var(--font-mono, ui-monospace, monospace)",
                  fontWeight: 700,
                  padding: "2px 8px",
                  borderRadius: "999px",
                  background: "color-mix(in srgb, var(--brand-terracotta) 14%, transparent)",
                  color: "var(--brand-terracotta)",
                }}
              >
                {racing || llmDone
                  ? `${Math.round(llmElapsedMs).toLocaleString()} / ${preset.llmMs.toLocaleString()} ms`
                  : `${preset.llmMs.toLocaleString()} ms baseline`}
              </span>
              <span
                style={{
                  fontSize: "11px",
                  fontFamily: "var(--font-mono, ui-monospace, monospace)",
                  padding: "2px 8px",
                  borderRadius: "999px",
                  background: "var(--panel)",
                  border: "1px solid var(--line)",
                  color: "var(--muted)",
                }}
              >
                {racing || llmDone
                  ? `${llmTokensTicked} / ${preset.llmOutTokens} output_tokens`
                  : `${preset.llmOutTokens} output_tokens`}
              </span>
            </div>
          </div>

          <div
            style={{
              height: "10px",
              borderRadius: "999px",
              background: "var(--line)",
              overflow: "hidden",
            }}
          >
            <div
              style={{
                width: `${llmPct}%`,
                height: "100%",
                borderRadius: "999px",
                background: "var(--brand-terracotta)",
              }}
            />
          </div>
        </div>

        {error && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              padding: "9px 12px",
              borderRadius: "10px",
              background: "color-mix(in srgb, var(--error) 12%, transparent)",
              border: "1px solid color-mix(in srgb, var(--error) 35%, transparent)",
              color: "var(--error)",
              fontSize: "12px",
            }}
          >
            <AlertTriangle size={14} />
            <span>{error}</span>
          </div>
        )}
      </div>

      {/* Cost-per-1M-Requests Calculator */}
      <div style={{ ...cardStyle, display: "grid", gap: "12px" }}>
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            justifyContent: "space-between",
            alignItems: "center",
            gap: "10px",
          }}
        >
          <span
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "7px",
              fontSize: "13px",
              fontWeight: 700,
              color: "var(--ink)",
            }}
          >
            <Coins size={15} style={{ color: "var(--accent)" }} />
            Cost-per-1M-Requests Calculator (L4 $0.80/hr vs. 9B Autoregressive)
          </span>
          <div style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
            {[1, 10, 50, 100].map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMonthlyMillions(m)}
                style={{
                  padding: "4px 10px",
                  borderRadius: "999px",
                  border:
                    monthlyMillions === m
                      ? "1px solid var(--accent)"
                      : "1px solid var(--line)",
                  background:
                    monthlyMillions === m ? "var(--accent-soft)" : "var(--soft)",
                  color: monthlyMillions === m ? "var(--accent)" : "var(--ink)",
                  fontSize: "11.5px",
                  fontFamily: "var(--font-mono, ui-monospace, monospace)",
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                {m}M reqs
              </button>
            ))}
          </div>
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 210px), 1fr))",
            gap: "10px",
          }}
        >
          <div
            style={{
              padding: "12px 14px",
              borderRadius: "10px",
              border: "1px solid color-mix(in srgb, var(--accent) 35%, var(--line))",
              background: "var(--accent-soft)",
            }}
          >
            <div style={{ fontSize: "11px", color: "var(--muted)", fontWeight: 600 }}>
              Herb-150M (L4 $0.80/hr)
            </div>
            <div
              style={{
                fontSize: "22px",
                fontWeight: 700,
                color: "var(--accent)",
                fontFamily: "var(--font-mono, ui-monospace, monospace)",
                marginTop: "4px",
              }}
            >
              ${herbCostTotal}
            </div>
            <div style={{ fontSize: "11px", color: "var(--muted)", marginTop: "2px" }}>
              0 output_tokens · &lt;4 ms p50
            </div>
          </div>

          <div
            style={{
              padding: "12px 14px",
              borderRadius: "10px",
              border: "1px solid var(--line)",
              background: "var(--soft)",
            }}
          >
            <div style={{ fontSize: "11px", color: "var(--muted)", fontWeight: 600 }}>
              9B Generative LLM ({preset.llmOutTokens} out tok/req)
            </div>
            <div
              style={{
                fontSize: "22px",
                fontWeight: 700,
                color: "var(--brand-terracotta)",
                fontFamily: "var(--font-mono, ui-monospace, monospace)",
                marginTop: "4px",
              }}
            >
              ${llmCostTotal}
            </div>
            <div style={{ fontSize: "11px", color: "var(--muted)", marginTop: "2px" }}>
              17.93 GiB VRAM · {preset.llmMs.toLocaleString()} ms p50
            </div>
          </div>

          <div
            style={{
              padding: "12px 14px",
              borderRadius: "10px",
              border: "1px solid var(--line)",
              background: "var(--soft)",
            }}
          >
            <div style={{ fontSize: "11px", color: "var(--muted)", fontWeight: 600 }}>
              Net Savings ({monthlyMillions}M reqs)
            </div>
            <div
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
                fontSize: "22px",
                fontWeight: 700,
                color: "var(--ink)",
                fontFamily: "var(--font-mono, ui-monospace, monospace)",
                marginTop: "4px",
              }}
            >
              <Flame size={18} style={{ color: "var(--accent)" }} />${savingsTotal}
            </div>
            <div style={{ fontSize: "11px", color: "var(--muted)", marginTop: "2px" }}>
              2,462×–5,923× compute savings
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
