"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowUpRight,
  CheckCircle2,
  Cpu,
  Layers,
  Play,
  ShieldCheck,
  Sliders,
  Sparkles,
} from "lucide-react";
import { readApiKey } from "../../lib/api-key";
import {
  DIAGNOSTIC_2_PACKING,
  LIVE_PROBE_PRESETS,
  SEALED_AREA_BREAKDOWN,
  SEALED_CALIBRATION_BINS,
  SEALED_GATE_CRITERIA,
  SEALED_INVARIANCE_GATE,
  WORKFLOW_MODELS,
  interpolateRisk,
  nearestEscalation,
} from "./reliabilityData";

function pct(v: number, digits = 1): string {
  return `${(v * 100).toFixed(digits)}%`;
}

interface ProbeRunCard {
  label: string;
  choice: string;
  confidence: number | null;
  upstreamMs: number | null;
  inferMs: number | null;
  inputTokens: number | null;
  truncated: boolean | null;
  maxSeqLen: number | null;
  probs: Record<string, number>;
}

function parseInferMs(serverTiming: string | null): number | null {
  if (!serverTiming) return null;
  const m = serverTiming.match(/infer\s*;\s*dur=([0-9]+(?:\.[0-9]+)?)/i);
  return m ? Number(m[1]) : null;
}

function extractChoiceResult(
  body: Record<string, unknown>,
  questionKey: string,
): { choice: string; confidence: number | null; probs: Record<string, number> } {
  const answers = (body.answers ?? body.results ?? {}) as Record<
    string,
    Record<string, unknown>
  >;
  const ans = answers[questionKey] ?? {};
  const rawProbs = (ans.probabilities ?? ans.probs ?? {}) as Record<
    string,
    number
  >;
  const probs: Record<string, number> = {};
  for (const [k, v] of Object.entries(rawProbs)) {
    if (typeof v === "number" && Number.isFinite(v)) probs[k] = v;
  }
  let choice =
    typeof ans.value === "string"
      ? ans.value
      : typeof ans.answer === "string"
        ? ans.answer
        : typeof ans.choice === "string"
          ? ans.choice
          : "";
  let confidence: number | null =
    typeof ans.confidence === "number" ? ans.confidence : null;
  const entries = Object.entries(probs).sort((a, b) => b[1] - a[1]);
  if (!choice && entries.length > 0) choice = entries[0][0];
  if (confidence === null && entries.length > 0) confidence = entries[0][1];
  return { choice: choice || "—", confidence, probs };
}

function maxProbDiff(
  a: Record<string, number>,
  b: Record<string, number>,
): number {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  let maxD = 0;
  for (const k of keys) {
    const d = Math.abs((a[k] ?? 0) - (b[k] ?? 0));
    if (d > maxD) maxD = d;
  }
  return maxD;
}

export function ReliabilityShowcase() {
  const [selectedModelId, setSelectedModelId] = useState<string>(
    WORKFLOW_MODELS[0].id,
  );
  const [coveragePct, setCoveragePct] = useState<number>(80);

  const [presetId, setPresetId] = useState<string>(LIVE_PROBE_PRESETS[0].id);
  const [probeModel, setProbeModel] = useState<string>("herb-380m");
  const [calModel, setCalModel] = useState<"380m" | "150m">("380m");
  const [probing, setProbing] = useState<boolean>(false);
  const [probeCards, setProbeCards] = useState<ProbeRunCard[] | null>(null);
  const [probeError, setProbeError] = useState<string | null>(null);

  const activeModel = useMemo(
    () =>
      WORKFLOW_MODELS.find((m) => m.id === selectedModelId) ??
      WORKFLOW_MODELS[0],
    [selectedModelId],
  );

  const activePreset = useMemo(
    () =>
      LIVE_PROBE_PRESETS.find((p) => p.id === presetId) ??
      LIVE_PROBE_PRESETS[0],
    [presetId],
  );

  const escalationPct = 100 - coveragePct;
  const activeRisk = interpolateRisk(activeModel.coverageCurve, coveragePct);
  const matchedEsc = nearestEscalation(activeModel, escalationPct);

  // SVG Risk-Coverage geometry
  const W = 560;
  const H = 260;
  const PAD_L = 52;
  const PAD_R = 20;
  const PAD_T = 18;
  const PAD_B = 38;
  const innerW = W - PAD_L - PAD_R;
  const innerH = H - PAD_T - PAD_B;

  const xForCov = (cov: number) => PAD_L + ((cov - 60) / 40) * innerW;
  const yForRisk = (risk: number) => PAD_T + (1 - Math.min(risk, 0.6) / 0.6) * innerH;

  async function runLiveProbe() {
    setProbing(true);
    setProbeError(null);
    setProbeCards(null);
    try {
      const apiKey = readApiKey();
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
        "x-herb-no-store": "1",
      };
      if (apiKey) headers["x-typesafe-api-key"] = apiKey;

      const uuidSuffix = ` [trace_id: 9f4c2a1b-8e07-4d2c-a319-7b6e1c52d401]`;
      const calls: Array<{ label: string; text: string; instructions: string }> = [
        {
          label: "Run #1 (Baseline)",
          text: activePreset.baseText,
          instructions: activePreset.question.instructions,
        },
        {
          label: "Run #2 (Exact Repeat)",
          text: activePreset.baseText,
          instructions: activePreset.question.instructions,
        },
        {
          label: "Run #3 (+UUID Trace + Paraphrase)",
          text: `${activePreset.baseText}${uuidSuffix}`,
          instructions: activePreset.paraphrasedInstructions,
        },
      ];

      const results: ProbeRunCard[] = [];
      for (const c of calls) {
        const res = await fetch("/api/span", {
          method: "POST",
          headers,
          body: JSON.stringify({
            model: probeModel,
            state: { [activePreset.stateKey]: c.text },
            questions: {
              [activePreset.questionKey]: {
                type: "choice",
                instructions: c.instructions,
                criteria: activePreset.question.criteria,
              },
            },
          }),
        });
        const body = (await res.json()) as Record<string, unknown>;
        if (!res.ok) {
          throw new Error(
            typeof body.error === "string"
              ? body.error
              : `Request failed (${res.status})`,
          );
        }
        const parsed = extractChoiceResult(body, activePreset.questionKey);
        const usage = (body._playgroundUsage ?? {}) as Record<string, unknown>;
        const upstreamMs =
          typeof usage.upstreamMs === "number"
            ? usage.upstreamMs
            : res.headers.get("x-herb-upstream-ms")
              ? Number(res.headers.get("x-herb-upstream-ms"))
              : null;
        const inferMs = parseInferMs(
          res.headers.get("server-timing") ??
            (typeof body._serverTiming === "string" ? body._serverTiming : null),
        );
        const inputTokens =
          typeof usage.inputTokens === "number" ? usage.inputTokens : null;
        const truncated =
          typeof usage.truncated === "boolean"
            ? usage.truncated
            : res.headers.get("x-herb-truncated") === "true"
              ? true
              : res.headers.get("x-herb-truncated") === "false"
                ? false
                : null;
        const maxSeqLen =
          typeof usage.maxSeqLen === "number"
            ? usage.maxSeqLen
            : res.headers.get("x-herb-max-seq-len")
              ? Number(res.headers.get("x-herb-max-seq-len"))
              : null;

        results.push({
          label: c.label,
          choice: parsed.choice,
          confidence: parsed.confidence,
          upstreamMs,
          inferMs,
          inputTokens,
          truncated,
          maxSeqLen,
          probs: parsed.probs,
        });
      }
      setProbeCards(results);
    } catch (err) {
      setProbeError(
        err instanceof Error
          ? err.message
          : "Live probe could not reach /api/span.",
      );
    } finally {
      setProbing(false);
    }
  }

  const repeatDelta =
    probeCards && probeCards.length >= 2
      ? maxProbDiff(probeCards[0].probs, probeCards[1].probs)
      : null;
  const repeatFlipped =
    probeCards && probeCards.length >= 2
      ? probeCards[0].choice !== probeCards[1].choice
      : false;
  const uuidFlipped =
    probeCards && probeCards.length >= 3
      ? probeCards[0].choice !== probeCards[2].choice
      : false;

  return (
    <main className="rel-page">
      {/* HERO & VERIFIED PROOF STRIP */}
      <section className="rel-hero">
        <div className="rel-eyebrow-row">
          <span className="rel-eyebrow">
            <ShieldCheck size={14} /> Verified Decision Reliability · Track 2C
          </span>
          <span className="rel-live-tag">
            Canonical API: POST /v1/systemone ·{" "}
            <Link href="/docs" style={{ color: "var(--accent)", textDecoration: "none" }}>
              OpenAPI Docs
            </Link>{" "}
            ·{" "}
            <Link href="/race" style={{ color: "var(--accent)", textDecoration: "none" }}>
              Speed Race <ArrowUpRight size={12} style={{ display: "inline", verticalAlign: "-1px" }} />
            </Link>
          </span>
        </div>

        <h1 className="rel-title">
          Deterministic Decisions, Calibrated Risk-Coverage
        </h1>
        <p className="rel-subtitle">
          Every metric below comes from reproducible, zero-leakage eval receipts
          across 6,000 live HTTPS repeatability calls, 128 fixed-policy
          enterprise workflow scenarios (384 typed decisions), 250 sealed
          perturbation families, and live AWS L4 32K context packing checks.
        </p>

        <div className="rel-kpi-strip">
          <div className="rel-kpi">
            <div className="rel-kpi-label">Live Repeatability (1,500 Pairs)</div>
            <div className="rel-kpi-value">0 / 1,500</div>
            <div className="rel-kpi-note">
              0.00% flips &amp; max Δp = 0.000000 on both Herb-150M &amp;
              Herb-380M (vs 23/1,500 Jev)
            </div>
          </div>

          <div className="rel-kpi">
            <div className="rel-kpi-label">Workflow Decisive Accuracy</div>
            <div className="rel-kpi-value">95.83%</div>
            <div className="rel-kpi-note">
              Herb-380M v3 (o1) · 0.00% over-deferral · 28.2 ms p50 · $1.78 / 1M
              decisions
            </div>
          </div>

          <div className="rel-kpi">
            <div className="rel-kpi-label">Cross-Question Isolation</div>
            <div className="rel-kpi-value">0.000000</div>
            <div className="rel-kpi-note">
              Exact 0/32 flips on local GB10 (max TV 0.000017 live AWS L4) with
              4Q + adversarial Q
            </div>
          </div>

          <div className="rel-kpi">
            <div className="rel-kpi-label">Native 32K Context Contract</div>
            <div className="rel-kpi-value">32,768 tok</div>
            <div className="rel-kpi-note">
              4/4 (100%) needle accuracy + explicit X-Herb-Truncated &amp;
              dropped-token headers
            </div>
          </div>
        </div>
      </section>

      {/* INTERACTIVE RISK-COVERAGE & SELECTIVE DEFERRAL EXPLORER */}
      <section className="rel-section">
        <div className="rel-section-head">
          <div>
            <h2 className="rel-section-title">
              Interactive Risk-Coverage &amp; Selective Deferral Explorer
            </h2>
            <p className="rel-section-sub">
              Drag the automation coverage slider to inspect how selective
              abstention trades human escalation budget for lower operational
              cost and residual action error.
            </p>
          </div>
          <div className="rel-model-pills" role="tablist" aria-label="Models">
            {WORKFLOW_MODELS.map((m) => (
              <button
                key={m.id}
                type="button"
                role="tab"
                aria-selected={m.id === activeModel.id}
                className={`rel-pill-btn ${m.id === activeModel.id ? "is-active" : ""}`}
                onClick={() => setSelectedModelId(m.id)}
              >
                <span
                  className="rel-dot"
                  style={{ backgroundColor: m.stroke }}
                />
                {m.name}
              </button>
            ))}
          </div>
        </div>

        <div className="rel-explorer-grid">
          <div className="rel-chart-card">
            <svg
              className="rel-chart-svg"
              viewBox={`0 0 ${W} ${H}`}
              role="img"
              aria-label="Risk-Coverage curve across Herb models"
            >
              {/* Grid lines */}
              {[0, 0.15, 0.3, 0.45, 0.6].map((r) => {
                const y = yForRisk(r);
                return (
                  <g key={r}>
                    <line
                      x1={PAD_L}
                      y1={y}
                      x2={W - PAD_R}
                      y2={y}
                      stroke="var(--line)"
                      strokeDasharray={r === 0 ? undefined : "3 3"}
                    />
                    <text
                      x={PAD_L - 8}
                      y={y + 4}
                      textAnchor="end"
                      fontSize="10.5"
                      fontFamily="var(--font-mono)"
                      fill="var(--muted)"
                    >
                      {Math.round(r * 100)}%
                    </text>
                  </g>
                );
              })}

              {/* X-axis ticks */}
              {[60, 75, 90, 100].map((c) => {
                const x = xForCov(c);
                return (
                  <g key={c}>
                    <line
                      x1={x}
                      y1={PAD_T}
                      x2={x}
                      y2={H - PAD_B}
                      stroke="var(--line)"
                      strokeOpacity="0.6"
                    />
                    <text
                      x={x}
                      y={H - PAD_B + 16}
                      textAnchor="middle"
                      fontSize="10.5"
                      fontFamily="var(--font-mono)"
                      fill="var(--muted)"
                    >
                      {c}% cov
                    </text>
                  </g>
                );
              })}

              {/* Shaded AURC area for active model */}
              <polygon
                points={[
                  ...activeModel.coverageCurve.map(
                    (p) => `${xForCov(p.coveragePct)},${yForRisk(p.selectiveRisk)}`,
                  ),
                  `${xForCov(100)},${yForRisk(0)}`,
                  `${xForCov(60)},${yForRisk(0)}`,
                ].join(" ")}
                fill={activeModel.stroke}
                fillOpacity="0.12"
              />

              {/* Model polylines */}
              {WORKFLOW_MODELS.map((m) => {
                const isActive = m.id === activeModel.id;
                const pts = m.coverageCurve
                  .map(
                    (p) => `${xForCov(p.coveragePct)},${yForRisk(p.selectiveRisk)}`,
                  )
                  .join(" ");
                return (
                  <g key={m.id}>
                    <polyline
                      fill="none"
                      stroke={m.stroke}
                      strokeWidth={isActive ? 3 : 1.75}
                      strokeOpacity={isActive ? 1 : 0.45}
                      points={pts}
                    />
                    {m.coverageCurve.map((p) => (
                      <circle
                        key={`${m.id}-${p.coveragePct}`}
                        cx={xForCov(p.coveragePct)}
                        cy={yForRisk(p.selectiveRisk)}
                        r={isActive ? 4 : 2.5}
                        fill={m.stroke}
                        fillOpacity={isActive ? 1 : 0.5}
                      />
                    ))}
                  </g>
                );
              })}

              {/* Active operating point reticle */}
              <line
                x1={xForCov(coveragePct)}
                y1={PAD_T}
                x2={xForCov(coveragePct)}
                y2={H - PAD_B}
                stroke={activeModel.stroke}
                strokeDasharray="4 3"
                strokeWidth="1.5"
              />
              <circle
                cx={xForCov(coveragePct)}
                cy={yForRisk(activeRisk)}
                r="6.5"
                fill="var(--panel)"
                stroke={activeModel.stroke}
                strokeWidth="3"
              />
            </svg>

            <div className="rel-slider-box">
              <div className="rel-slider-header">
                <span>
                  <Sliders
                    size={13}
                    style={{ display: "inline", verticalAlign: "-2px", marginRight: 6 }}
                  />
                  Automated Coverage vs Human Escalation
                </span>
                <span className="rel-slider-val">
                  {coveragePct}% Automated · {escalationPct}% Escalated
                </span>
              </div>
              <input
                type="range"
                className="rel-range"
                min={60}
                max={100}
                step={5}
                value={coveragePct}
                onChange={(e) => setCoveragePct(Number(e.target.value))}
                aria-label="Automated coverage percentage"
              />
              <div className="rel-snap-row">
                {[
                  { cov: 100, label: "100% cov (0% esc)" },
                  { cov: 90, label: "90% cov (10% esc)" },
                  { cov: 80, label: "80% cov (20% esc)" },
                  { cov: 70, label: "70% cov (30% esc)" },
                  { cov: 60, label: "60% cov (40% esc)" },
                ].map((s) => (
                  <button
                    key={s.cov}
                    type="button"
                    className={`rel-snap-btn ${coveragePct === s.cov ? "is-active" : ""}`}
                    onClick={() => setCoveragePct(s.cov)}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="rel-readout-stack">
            <div className="rel-readout-card">
              <div className="rel-readout-title">
                {activeModel.name} · {activeModel.badge}
              </div>
              <div className="rel-stat-grid">
                <div className="rel-stat">
                  <div className="rel-stat-k">
                    Selective Risk @ {coveragePct}% Cov
                  </div>
                  <div className="rel-stat-v is-good">{pct(activeRisk)}</div>
                </div>
                <div className="rel-stat">
                  <div className="rel-stat-k">AURC (Lower = Better)</div>
                  <div className="rel-stat-v">
                    {activeModel.summary.aurc.toFixed(4)}
                  </div>
                </div>
                <div className="rel-stat">
                  <div className="rel-stat-k">Decisive Accuracy</div>
                  <div className="rel-stat-v is-good">
                    {pct(activeModel.summary.decisiveAccuracy, 2)}
                  </div>
                </div>
                <div className="rel-stat">
                  <div className="rel-stat-k">Over-Deferral Rate</div>
                  <div
                    className={`rel-stat-v ${activeModel.summary.overDeferralRate === 0 ? "is-good" : "is-warn"}`}
                  >
                    {pct(activeModel.summary.overDeferralRate, 2)}
                  </div>
                </div>
              </div>
            </div>

            <div className="rel-readout-card">
              <div className="rel-readout-title">
                Matched Escalation Operating Point (~{matchedEsc.targetPct}%
                Escalation Budget)
              </div>
              <div className="rel-stat-grid">
                <div className="rel-stat">
                  <div className="rel-stat-k">Mean Operational Cost</div>
                  <div className="rel-stat-v">
                    {matchedEsc.meanOperationalCost.toFixed(2)}
                  </div>
                </div>
                <div className="rel-stat">
                  <div className="rel-stat-k">Residual Action Error</div>
                  <div className="rel-stat-v">
                    {pct(matchedEsc.residualActionErrorRate)}
                  </div>
                </div>
                <div className="rel-stat">
                  <div className="rel-stat-k">p50 Episode Latency</div>
                  <div className="rel-stat-v">
                    {activeModel.latencyCost.p50EpisodeMs.toFixed(1)} ms
                  </div>
                </div>
                <div className="rel-stat">
                  <div className="rel-stat-k">Est. Cost / 1M Decisions</div>
                  <div className="rel-stat-v is-good">
                    ${activeModel.latencyCost.estUsdPer1MDecisions.toFixed(2)}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4-DOMAIN WORKFLOW REPLAY MATRIX */}
      <section className="rel-section">
        <div className="rel-section-head">
          <div>
            <h2 className="rel-section-title">
              Enterprise Workflow Replay Breakdown (128 Scenarios · 384
              Decisions)
            </h2>
            <p className="rel-section-sub">
              Showing verified fixed-policy performance for{" "}
              <strong>{activeModel.name}</strong> across all 4 operational
              domains.
            </p>
          </div>
          <span className="rel-live-tag">
            <Layers
              size={13}
              style={{ display: "inline", verticalAlign: "-2px", marginRight: 5 }}
            />
            choice · noul · score
          </span>
        </div>

        <div className="rel-domain-grid">
          {activeModel.domains.map((d) => (
            <div key={d.id} className="rel-domain-card">
              <div className="rel-domain-name">{d.label}</div>

              <div className="rel-bar-row">
                <div className="rel-bar-label">
                  <span>Decisive Acc</span>
                  <span>{pct(d.decisiveAccuracy)}</span>
                </div>
                <div className="rel-bar-track">
                  <div
                    className="rel-bar-fill"
                    style={{ width: `${Math.round(d.decisiveAccuracy * 100)}%` }}
                  />
                </div>
              </div>

              <div className="rel-bar-row">
                <div className="rel-bar-label">
                  <span>Action Acc</span>
                  <span>{pct(d.actionAccuracy)}</span>
                </div>
                <div className="rel-bar-track">
                  <div
                    className="rel-bar-fill"
                    style={{ width: `${Math.round(d.actionAccuracy * 100)}%` }}
                  />
                </div>
              </div>

              <div className="rel-bar-row" style={{ marginBottom: 0 }}>
                <div className="rel-bar-label">
                  <span>Over-Deferral · AURC</span>
                  <span>
                    {pct(d.overDeferralRate, 0)} · {d.aurc.toFixed(3)}
                  </span>
                </div>
                <div className="rel-bar-track">
                  <div
                    className="rel-bar-fill is-terracotta"
                    style={{
                      width: `${Math.min(100, Math.round(d.aurc * 150))}%`,
                    }}
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* SEALED INVARIANCE GATE + LIVE REPEATABILITY PROBER */}
      <section className="rel-section">
        <div className="rel-section-head">
          <div>
            <h2 className="rel-section-title">
              Sealed Perturbation Gate &amp; Live Determinism Prober
            </h2>
            <p className="rel-section-sub">
              Honest baseline (`5/10 NO-GO`) on {SEALED_INVARIANCE_GATE.families} sealed
              families ({SEALED_INVARIANCE_GATE.rows.toLocaleString()} rows) +
              live 3-request repeatability &amp; UUID/paraphrase test against{" "}
              <code>POST /api/span</code> (<code>X-Herb-Truncated</code> +{" "}
              <code>Server-Timing</code>).
            </p>
          </div>
          <span className="rel-eyebrow">
            <Sparkles size={13} /> Track 1A Brier+JS Ladder In Progress
          </span>
        </div>

        <div className="rel-split-grid">
          <div>
            <table className="rel-table">
              <thead>
                <tr>
                  <th>Preregistered Gate Metric</th>
                  <th>Threshold</th>
                  <th>Herb-380M v3</th>
                  <th>Herb-150M v1.1.4</th>
                </tr>
              </thead>
              <tbody>
                {SEALED_GATE_CRITERIA.map((row) => (
                  <tr key={row.id}>
                    <td>{row.metric}</td>
                    <td className="mono">{row.thresholdLabel}</td>
                    <td className="mono">
                      <span
                        className={`rel-badge ${row.v380mPass ? "is-pass" : "is-fail"}`}
                        style={{ marginRight: 6 }}
                      >
                        {row.v380mPass ? "PASS" : "FAIL"}
                      </span>
                      {row.v380mDisplay}
                    </td>
                    <td className="mono">
                      <span
                        className={`rel-badge ${row.v150mPass ? "is-pass" : "is-fail"}`}
                        style={{ marginRight: 6 }}
                      >
                        {row.v150mPass ? "PASS" : "FAIL"}
                      </span>
                      {row.v150mDisplay}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="rel-callout">
              <strong>Honest R&amp;D Focus (Track 1A):</strong> Exact
              repeatability is already bit-exact (0/1,500). Our active $0/hr
              Spark training ladder (<code>arm0_ce_brier_05</code> vs{" "}
              <code>arm1_consistency_no_teacher</code>) specifically targets
              UUID noise, paraphrase invariance, and Brier calibration without
              adding serving latency.
            </div>
          </div>

          <div className="rel-prober-box">
            <div className="rel-readout-title">
              <Activity
                size={12}
                style={{ display: "inline", verticalAlign: "-1px", marginRight: 5 }}
              />
              Live Repeatability &amp; Surface Perturbation Test (3 No-Store Calls)
            </div>

            <div className="rel-preset-row">
              {LIVE_PROBE_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className={`rel-snap-btn ${p.id === activePreset.id ? "is-active" : ""}`}
                  onClick={() => {
                    setPresetId(p.id);
                    setProbeCards(null);
                    setProbeError(null);
                  }}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <div className="rel-prompt-preview">
              <strong>{activePreset.domain}:</strong> {activePreset.baseText}
            </div>

            <div className="rel-prober-actions">
              <select
                className="rel-select"
                value={probeModel}
                onChange={(e) => setProbeModel(e.target.value)}
                aria-label="Live probe model"
              >
                <option value="herb-380m">herb-380m</option>
                <option value="herb-150m">herb-150m</option>
              </select>

              <button
                type="button"
                className="rel-primary-btn"
                onClick={runLiveProbe}
                disabled={probing}
              >
                <Play size={14} />
                {probing
                  ? "Running 3 live calls…"
                  : "Run Live Repeat + UUID Check"}
              </button>
            </div>

            {probeError && <div className="rel-probe-error">{probeError}</div>}

            {probeCards && (
              <>
                <div className="rel-probe-results">
                  {probeCards.map((c) => (
                    <div key={c.label} className="rel-probe-card">
                      <div className="rel-probe-card-head">{c.label}</div>
                      <div className="rel-probe-choice">{c.choice}</div>
                      <div className="rel-live-tag">
                        p ={" "}
                        {c.confidence !== null
                          ? c.confidence.toFixed(4)
                          : "—"}
                        {c.inferMs !== null
                          ? ` · infer ${c.inferMs.toFixed(2)} ms`
                          : c.upstreamMs !== null
                            ? ` · ${c.upstreamMs.toFixed(1)} ms`
                            : ""}
                        {c.truncated !== null
                          ? ` · trunc=${String(c.truncated)}`
                          : ""}
                      </div>
                    </div>
                  ))}
                </div>
                <div className="rel-probe-banner">
                  <CheckCircle2
                    size={13}
                    style={{ display: "inline", verticalAlign: "-2px", marginRight: 6 }}
                  />
                  Repeat Check:{" "}
                  {repeatFlipped ? "FLIP DETECTED" : "0 Flips (Identical)"} ·
                  max Δp ={" "}
                  {repeatDelta !== null ? repeatDelta.toFixed(6) : "—"} · UUID +
                  Paraphrase:{" "}
                  {uuidFlipped ? "Shifted" : "Invariant (0 Flip)"}
                </div>
              </>
            )}
          </div>
        </div>
      </section>

      {/* SEALED 10-BIN CALIBRATION & AREA DIAGNOSTIC */}
      <section className="rel-section">
        <div className="rel-section-head">
          <div>
            <h2 className="rel-section-title">
              10-Bin Calibration Reliability &amp; Failure-Area Diagnostics
            </h2>
            <p className="rel-section-sub">
              Private sealed gate (2,250 rows across 5 cognitive slices) — showing
              where baseline confidence over-predicts and where <code>Herb-380M</code>{" "}
              leads.
            </p>
          </div>
          <div className="rel-model-pills" role="tablist" aria-label="Calibration model">
            <button
              type="button"
              role="tab"
              aria-selected={calModel === "380m"}
              className={`rel-pill-btn ${calModel === "380m" ? "is-active" : ""}`}
              onClick={() => setCalModel("380m")}
            >
              Herb-380M v3 (ECE 0.0816)
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={calModel === "150m"}
              className={`rel-pill-btn ${calModel === "150m" ? "is-active" : ""}`}
              onClick={() => setCalModel("150m")}
            >
              Herb-150M v1.1.4 (ECE 0.1125)
            </button>
          </div>
        </div>

        <div className="rel-cal-grid">
          <div className="rel-chart-card">
            <div className="rel-readout-title">
              Confidence vs Observed Accuracy ({calModel === "380m" ? "Herb-380M v3" : "Herb-150M v1.1.4"})
            </div>
            <svg
              className="rel-chart-svg"
              viewBox="0 0 420 260"
              role="img"
              aria-label="10-bin calibration reliability diagram"
            >
              {[0.2, 0.4, 0.6, 0.8, 1.0].map((v) => {
                const x = 44 + ((v - 0.2) / 0.8) * 356;
                const y = 20 + (1 - (v - 0.2) / 0.8) * 204;
                return (
                  <g key={v}>
                    <line x1={44} y1={y} x2={400} y2={y} stroke="var(--line)" strokeDasharray="3 3" />
                    <text x={38} y={y + 4} textAnchor="end" fontSize="10" fontFamily="var(--font-mono)" fill="var(--muted)">
                      {Math.round(v * 100)}%
                    </text>
                    <text x={x} y={242} textAnchor="middle" fontSize="10" fontFamily="var(--font-mono)" fill="var(--muted)">
                      {Math.round(v * 100)}%
                    </text>
                  </g>
                );
              })}
              <line
                x1={44}
                y1={224}
                x2={400}
                y2={20}
                stroke="var(--muted)"
                strokeDasharray="4 4"
                strokeOpacity="0.6"
              />
              <polyline
                fill="none"
                stroke={calModel === "380m" ? "#1a5c48" : "#d4522a"}
                strokeWidth="2.5"
                points={SEALED_CALIBRATION_BINS[calModel]
                  .map((b) => {
                    const cx = 44 + ((b.meanConf - 0.2) / 0.8) * 356;
                    const cy = 20 + (1 - (b.accuracy - 0.2) / 0.8) * 204;
                    return `${cx},${cy}`;
                  })
                  .join(" ")}
              />
              {SEALED_CALIBRATION_BINS[calModel].map((b) => {
                const cx = 44 + ((b.meanConf - 0.2) / 0.8) * 356;
                const cy = 20 + (1 - (b.accuracy - 0.2) / 0.8) * 204;
                const r = Math.max(4, Math.min(11, Math.sqrt(b.count) * 0.3));
                return (
                  <circle
                    key={b.rangeLabel}
                    cx={cx}
                    cy={cy}
                    r={r}
                    fill={calModel === "380m" ? "#1a5c48" : "#d4522a"}
                    fillOpacity="0.85"
                  >
                    <title>{`${b.rangeLabel}: n=${b.count}, conf=${(b.meanConf * 100).toFixed(1)}%, acc=${(b.accuracy * 100).toFixed(1)}%`}</title>
                  </circle>
                );
              })}
            </svg>
          </div>

          <div style={{ overflowX: "auto" }}>
            <table className="rel-table">
              <thead>
                <tr>
                  <th>Cognitive Slice</th>
                  <th>UUID Flip</th>
                  <th>Para Flip</th>
                  <th>CF Both-OK</th>
                  <th>o1 Acc</th>
                  <th>ECE</th>
                </tr>
              </thead>
              <tbody>
                {SEALED_AREA_BREAKDOWN[calModel].map((row) => (
                  <tr key={row.area}>
                    <td><strong>{row.label}</strong></td>
                    <td className="mono">{row.uuidFlipPct.toFixed(1)}%</td>
                    <td className="mono">{row.paraFlipPct.toFixed(1)}%</td>
                    <td className="mono">{row.cfBothOkPct.toFixed(1)}%</td>
                    <td className="mono">{row.o1AccPct.toFixed(1)}%</td>
                    <td className="mono">{row.ece.toFixed(4)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* DIAGNOSTIC 2: 32K CONTEXT & 4Q ISOLATION PROOF */}
      <section className="rel-section">
        <div className="rel-section-head">
          <div>
            <h2 className="rel-section-title">
              Diagnostic 2: Cross-Question Isolation &amp; 32K Context Packing
            </h2>
            <p className="rel-section-sub">
              Verified across live AWS L4 endpoints and local GB10 Rust{" "}
              <code>herb-serve-rs</code> (<code>cu_seqlens</code> varlen
              isolation + <code>HERB_MAX_SEQ_LEN=32768</code> +{" "}
              <code>X-Herb-Truncated</code>).
            </p>
          </div>
          <span className="rel-live-tag">
            <Cpu
              size={13}
              style={{ display: "inline", verticalAlign: "-2px", marginRight: 5 }}
            />
            Zero silent truncation
          </span>
        </div>

        <table className="rel-table">
          <thead>
            <tr>
              <th>Endpoint</th>
              <th>Live L4 Max TV Leakage</th>
              <th>Local GB10 Max TV</th>
              <th>1Q (256 tok)</th>
              <th>4Q Packed (256 tok)</th>
              <th>4Q Long Speedup</th>
              <th>16K Needle</th>
            </tr>
          </thead>
          <tbody>
            {DIAGNOSTIC_2_PACKING.map((row) => (
              <tr key={row.endpoint}>
                <td>
                  <strong>{row.endpoint}</strong>
                </td>
                <td className="mono">{row.maxTvLeakage}</td>
                <td className="mono">{row.localGb10MaxTv}</td>
                <td className="mono">{row.q1ShortMs}</td>
                <td className="mono">{row.q4PackedShortMs}</td>
                <td className="mono">{row.q4LongSpeedup}</td>
                <td className="mono">{row.needleAt16k}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </main>
  );
}
