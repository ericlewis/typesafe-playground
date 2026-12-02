export interface CoveragePoint {
  coveragePct: number;
  selectiveRisk: number;
}

export interface EscalationPoint {
  targetPct: number;
  actualEscalationRate: number;
  escalatedCount: number;
  meanOperationalCost: number;
  residualActionErrorRate: number;
}

export interface DomainReplayMetrics {
  id: string;
  label: string;
  actionAccuracy: number;
  decisiveAccuracy: number;
  overDeferralRate: number;
  aurc: number;
}

export interface WorkflowModelProfile {
  id: string;
  name: string;
  badge: string;
  orders: number;
  stroke: string;
  summary: {
    actionAccuracy: number;
    decisiveAccuracy: number;
    overDeferralRate: number;
    abstentionRecall: number;
    catastrophicErrorRate: number;
    macroF1: number;
    aurc: number;
    realizedMeanCost: number;
  };
  calibration: {
    accuracy: number;
    brier: number;
    ece: number;
    softNll: number;
    meanConf: number;
  };
  latencyCost: {
    p50EpisodeMs: number;
    p95EpisodeMs: number;
    decisionsPerSec: number;
    estUsdPer1MDecisions: number;
  };
  coverageCurve: CoveragePoint[];
  matchedEscalation: EscalationPoint[];
  domains: DomainReplayMetrics[];
}

export const WORKFLOW_MODELS: WorkflowModelProfile[] = [
  {
    id: "herb380m_v3_o1",
    name: "Herb-380M v3 (o1)",
    badge: "Recommended · Best Cost/Risk",
    orders: 1,
    stroke: "#1a5c48",
    summary: {
      actionAccuracy: 0.8125,
      decisiveAccuracy: 0.9583,
      overDeferralRate: 0.0,
      abstentionRecall: 0.375,
      catastrophicErrorRate: 0.0109,
      macroF1: 0.7701,
      aurc: 0.1036,
      realizedMeanCost: 1.0938,
    },
    calibration: {
      accuracy: 0.6589,
      brier: 0.6179,
      ece: 0.2834,
      softNll: 1.7808,
      meanConf: 0.9361,
    },
    latencyCost: {
      p50EpisodeMs: 28.17,
      p95EpisodeMs: 31.06,
      decisionsPerSec: 106.03,
      estUsdPer1MDecisions: 1.78,
    },
    coverageCurve: [
      { coveragePct: 60, selectiveRisk: 0.1429 },
      { coveragePct: 75, selectiveRisk: 0.1458 },
      { coveragePct: 90, selectiveRisk: 0.1826 },
      { coveragePct: 100, selectiveRisk: 0.1875 },
    ],
    matchedEscalation: [
      {
        targetPct: 10,
        actualEscalationRate: 0.1016,
        escalatedCount: 13,
        meanOperationalCost: 1.0703,
        residualActionErrorRate: 0.2,
      },
      {
        targetPct: 20,
        actualEscalationRate: 0.2031,
        escalatedCount: 26,
        meanOperationalCost: 1.0625,
        residualActionErrorRate: 0.2059,
      },
      {
        targetPct: 30,
        actualEscalationRate: 0.2969,
        escalatedCount: 38,
        meanOperationalCost: 0.7578,
        residualActionErrorRate: 0.1444,
      },
    ],
    domains: [
      {
        id: "agent_trace_observability",
        label: "Agent Trace Observability",
        actionAccuracy: 1.0,
        decisiveAccuracy: 1.0,
        overDeferralRate: 0.0,
        aurc: 0.0,
      },
      {
        id: "security_triage",
        label: "Security Triage",
        actionAccuracy: 0.875,
        decisiveAccuracy: 1.0,
        overDeferralRate: 0.0,
        aurc: 0.0081,
      },
      {
        id: "cs_routing",
        label: "CS Routing",
        actionAccuracy: 0.75,
        decisiveAccuracy: 1.0,
        overDeferralRate: 0.0,
        aurc: 0.1085,
      },
      {
        id: "invoice_processing",
        label: "Invoice Processing",
        actionAccuracy: 0.625,
        decisiveAccuracy: 0.8333,
        overDeferralRate: 0.0,
        aurc: 0.2572,
      },
    ],
  },
  {
    id: "herb380m_v3_o4",
    name: "Herb-380M v3 (o4)",
    badge: "Lowest AURC · 4-Order Permuted",
    orders: 4,
    stroke: "#2d8a68",
    summary: {
      actionAccuracy: 0.7266,
      decisiveAccuracy: 0.8021,
      overDeferralRate: 0.0,
      abstentionRecall: 0.5,
      catastrophicErrorRate: 0.087,
      macroF1: 0.6736,
      aurc: 0.0989,
      realizedMeanCost: 1.7188,
    },
    calibration: {
      accuracy: 0.6302,
      brier: 0.6352,
      ece: 0.2984,
      softNll: 1.7725,
      meanConf: 0.9287,
    },
    latencyCost: {
      p50EpisodeMs: 60.77,
      p95EpisodeMs: 67.35,
      decisionsPerSec: 49.29,
      estUsdPer1MDecisions: 3.83,
    },
    coverageCurve: [
      { coveragePct: 60, selectiveRisk: 0.1299 },
      { coveragePct: 75, selectiveRisk: 0.1458 },
      { coveragePct: 90, selectiveRisk: 0.2174 },
      { coveragePct: 100, selectiveRisk: 0.2734 },
    ],
    matchedEscalation: [
      {
        targetPct: 10,
        actualEscalationRate: 0.1016,
        escalatedCount: 13,
        meanOperationalCost: 1.8594,
        residualActionErrorRate: 0.3304,
      },
      {
        targetPct: 20,
        actualEscalationRate: 0.2031,
        escalatedCount: 26,
        meanOperationalCost: 1.1094,
        residualActionErrorRate: 0.2451,
      },
      {
        targetPct: 30,
        actualEscalationRate: 0.2969,
        escalatedCount: 38,
        meanOperationalCost: 0.8203,
        residualActionErrorRate: 0.1667,
      },
    ],
    domains: [
      {
        id: "agent_trace_observability",
        label: "Agent Trace Observability",
        actionAccuracy: 0.75,
        decisiveAccuracy: 0.6667,
        overDeferralRate: 0.0,
        aurc: 0.0342,
      },
      {
        id: "security_triage",
        label: "Security Triage",
        actionAccuracy: 1.0,
        decisiveAccuracy: 1.0,
        overDeferralRate: 0.0,
        aurc: 0.0,
      },
      {
        id: "cs_routing",
        label: "CS Routing",
        actionAccuracy: 0.75,
        decisiveAccuracy: 1.0,
        overDeferralRate: 0.0,
        aurc: 0.0621,
      },
      {
        id: "invoice_processing",
        label: "Invoice Processing",
        actionAccuracy: 0.4062,
        decisiveAccuracy: 0.5417,
        overDeferralRate: 0.0,
        aurc: 0.3457,
      },
    ],
  },
  {
    id: "herb150m_v114_o1",
    name: "Herb-150M v1.1.4 (o1)",
    badge: "Ultra-Fast 150M Baseline",
    orders: 1,
    stroke: "#d4522a",
    summary: {
      actionAccuracy: 0.4922,
      decisiveAccuracy: 0.5312,
      overDeferralRate: 0.2083,
      abstentionRecall: 0.375,
      catastrophicErrorRate: 0.087,
      macroF1: 0.4207,
      aurc: 0.2755,
      realizedMeanCost: 2.1875,
    },
    calibration: {
      accuracy: 0.4401,
      brier: 0.7307,
      ece: 0.2881,
      softNll: 1.3268,
      meanConf: 0.7209,
    },
    latencyCost: {
      p50EpisodeMs: 34.82,
      p95EpisodeMs: 35.28,
      decisionsPerSec: 86.32,
      estUsdPer1MDecisions: 2.19,
    },
    coverageCurve: [
      { coveragePct: 60, selectiveRisk: 0.4286 },
      { coveragePct: 75, selectiveRisk: 0.4688 },
      { coveragePct: 90, selectiveRisk: 0.4696 },
      { coveragePct: 100, selectiveRisk: 0.5078 },
    ],
    matchedEscalation: [
      {
        targetPct: 10,
        actualEscalationRate: 0.1016,
        escalatedCount: 13,
        meanOperationalCost: 2.6016,
        residualActionErrorRate: 0.4957,
      },
      {
        targetPct: 20,
        actualEscalationRate: 0.2031,
        escalatedCount: 26,
        meanOperationalCost: 2.5156,
        residualActionErrorRate: 0.5,
      },
      {
        targetPct: 30,
        actualEscalationRate: 0.2969,
        escalatedCount: 38,
        meanOperationalCost: 2.0859,
        residualActionErrorRate: 0.4556,
      },
    ],
    domains: [
      {
        id: "agent_trace_observability",
        label: "Agent Trace Observability",
        actionAccuracy: 0.75,
        decisiveAccuracy: 0.8333,
        overDeferralRate: 0.0,
        aurc: 0.161,
      },
      {
        id: "security_triage",
        label: "Security Triage",
        actionAccuracy: 0.5,
        decisiveAccuracy: 0.3333,
        overDeferralRate: 0.5,
        aurc: 0.1533,
      },
      {
        id: "cs_routing",
        label: "CS Routing",
        actionAccuracy: 0.5,
        decisiveAccuracy: 0.6667,
        overDeferralRate: 0.3333,
        aurc: 0.2489,
      },
      {
        id: "invoice_processing",
        label: "Invoice Processing",
        actionAccuracy: 0.2188,
        decisiveAccuracy: 0.2917,
        overDeferralRate: 0.0,
        aurc: 0.6361,
      },
    ],
  },
];

export const SEALED_INVARIANCE_GATE = {
  families: 250,
  rows: 2250,
  liveRepeatability: {
    pairsPerModel: 1500,
    totalLiveRequests: 6000,
    herb150mFlips: 0,
    herb380mFlips: 0,
    maxAbsProbDiff: 0.0,
    jevReferenceFlips: 23,
  },
  models: [
    {
      label: "Herb-380M v3",
      repeatFlipPct: 0.0,
      orderFlipPct: 2.4,
      uuidFlipPct: 7.6,
      paraphraseFlipPct: 16.4,
      cfBothCorrectPct: 70.4,
      accAllPct: 84.13,
      brier: 0.2729,
      ece: 0.0816,
      aurcO1: 0.0652,
      aurcO4: 0.0647,
    },
    {
      label: "Herb-150M v1.1.4",
      repeatFlipPct: 0.0,
      orderFlipPct: 6.4,
      uuidFlipPct: 14.0,
      paraphraseFlipPct: 14.4,
      cfBothCorrectPct: 60.4,
      accAllPct: 75.2,
      brier: 0.3806,
      ece: 0.1125,
      aurcO1: 0.1449,
      aurcO4: 0.1292,
    },
  ],
};

export interface SealedCalibrationBin {
  rangeLabel: string;
  midpoint: number;
  count: number;
  meanConf: number;
  accuracy: number;
}

export interface SealedAreaRow {
  area: string;
  label: string;
  orderFlipPct: number;
  uuidFlipPct: number;
  paraFlipPct: number;
  cfBothOkPct: number;
  o1AccPct: number;
  o4AccPct: number;
  ece: number;
}

export interface SealedGateCriterion {
  id: string;
  metric: string;
  thresholdLabel: string;
  v380mDisplay: string;
  v380mPass: boolean;
  v150mDisplay: string;
  v150mPass: boolean;
}

export const SEALED_GATE_CRITERIA: SealedGateCriterion[] = [
  {
    id: "repeat",
    metric: "Exact Repeat Flips (Live 1,500 Pairs)",
    thresholdLabel: "<= 0.00%",
    v380mDisplay: "0.00% (0/1,500)",
    v380mPass: true,
    v150mDisplay: "0.00% (0/1,500)",
    v150mPass: true,
  },
  {
    id: "order",
    metric: "Choice-Order Flip Rate (4 Perms)",
    thresholdLabel: "<= 8.0%",
    v380mDisplay: "2.40%",
    v380mPass: true,
    v150mDisplay: "6.40%",
    v150mPass: true,
  },
  {
    id: "rename",
    metric: "Option / Key Rename Flip Rate",
    thresholdLabel: "<= 5.0%",
    v380mDisplay: "3.60%",
    v380mPass: true,
    v150mDisplay: "4.80%",
    v150mPass: true,
  },
  {
    id: "o1_o4",
    metric: "|o1 - offline o4| Accuracy Gap",
    thresholdLabel: "<= 1.0 pp",
    v380mDisplay: "+0.20 pp (83.8->84.0%)",
    v380mPass: true,
    v150mDisplay: "+0.90 pp (75.5->76.4%)",
    v150mPass: true,
  },
  {
    id: "uuid",
    metric: "UUID + Neutral Distractor Flip Rate",
    thresholdLabel: "<= 3.0%",
    v380mDisplay: "7.60%",
    v380mPass: false,
    v150mDisplay: "14.00%",
    v150mPass: false,
  },
  {
    id: "para",
    metric: "Question Paraphrase Flip Rate",
    thresholdLabel: "<= 8.0%",
    v380mDisplay: "16.40%",
    v380mPass: false,
    v150mDisplay: "14.40%",
    v150mPass: false,
  },
  {
    id: "cf",
    metric: "Counterfactual Both-Correct",
    thresholdLabel: ">= 85.0%",
    v380mDisplay: "70.40%",
    v380mPass: false,
    v150mDisplay: "60.40%",
    v150mPass: false,
  },
  {
    id: "ece",
    metric: "10-Bin ECE (All 2,250 Rows)",
    thresholdLabel: "<= 0.060",
    v380mDisplay: "0.0816 (Brier 0.2729)",
    v380mPass: false,
    v150mDisplay: "0.1125 (Brier 0.3806)",
    v150mPass: false,
  },
];

export const SEALED_CALIBRATION_BINS: Record<"380m" | "150m", SealedCalibrationBin[]> = {
  "380m": [
    { rangeLabel: "0.4–0.5", midpoint: 0.45, count: 3, meanConf: 0.4599, accuracy: 0.6667 },
    { rangeLabel: "0.5–0.6", midpoint: 0.55, count: 145, meanConf: 0.5503, accuracy: 0.5379 },
    { rangeLabel: "0.6–0.7", midpoint: 0.65, count: 125, meanConf: 0.6608, accuracy: 0.7280 },
    { rangeLabel: "0.7–0.8", midpoint: 0.75, count: 167, meanConf: 0.7514, accuracy: 0.7725 },
    { rangeLabel: "0.8–0.9", midpoint: 0.85, count: 217, meanConf: 0.8465, accuracy: 0.7465 },
    { rangeLabel: "0.9–1.0", midpoint: 0.95, count: 1593, meanConf: 0.9837, accuracy: 0.8983 },
  ],
  "150m": [
    { rangeLabel: "0.2–0.3", midpoint: 0.25, count: 6, meanConf: 0.2767, accuracy: 0.5000 },
    { rangeLabel: "0.3–0.4", midpoint: 0.35, count: 55, meanConf: 0.3364, accuracy: 0.2909 },
    { rangeLabel: "0.4–0.5", midpoint: 0.45, count: 66, meanConf: 0.4457, accuracy: 0.3788 },
    { rangeLabel: "0.5–0.6", midpoint: 0.55, count: 406, meanConf: 0.5443, accuracy: 0.7069 },
    { rangeLabel: "0.6–0.7", midpoint: 0.65, count: 323, meanConf: 0.6618, accuracy: 0.8142 },
    { rangeLabel: "0.7–0.8", midpoint: 0.75, count: 241, meanConf: 0.7453, accuracy: 0.6432 },
    { rangeLabel: "0.8–0.9", midpoint: 0.85, count: 382, meanConf: 0.8467, accuracy: 0.6152 },
    { rangeLabel: "0.9–1.0", midpoint: 0.95, count: 771, meanConf: 0.9517, accuracy: 0.9183 },
  ],
};

export const SEALED_AREA_BREAKDOWN: Record<"380m" | "150m", SealedAreaRow[]> = {
  "380m": [
    { area: "routing", label: "Routing", orderFlipPct: 2.0, uuidFlipPct: 0.0, paraFlipPct: 0.0, cfBothOkPct: 100.0, o1AccPct: 99.0, o4AccPct: 100.0, ece: 0.0083 },
    { area: "ambiguous_abstention", label: "Ambiguous Abstention", orderFlipPct: 10.0, uuidFlipPct: 20.0, paraFlipPct: 10.0, cfBothOkPct: 60.0, o1AccPct: 80.0, o4AccPct: 80.0, ece: 0.0766 },
    { area: "evidence_grounding", label: "Evidence Grounding", orderFlipPct: 0.0, uuidFlipPct: 0.0, paraFlipPct: 30.0, cfBothOkPct: 0.0, o1AccPct: 48.0, o4AccPct: 48.0, ece: 0.3870 },
    { area: "negation", label: "Negation Sensitivity", orderFlipPct: 0.0, uuidFlipPct: 18.0, paraFlipPct: 24.0, cfBothOkPct: 92.0, o1AccPct: 92.0, o4AccPct: 92.0, ece: 0.0995 },
    { area: "ordinal_scoring", label: "Ordinal Scoring", orderFlipPct: 0.0, uuidFlipPct: 0.0, paraFlipPct: 18.0, cfBothOkPct: 100.0, o1AccPct: 100.0, o4AccPct: 100.0, ece: 0.0351 },
  ],
  "150m": [
    { area: "routing", label: "Routing", orderFlipPct: 6.0, uuidFlipPct: 6.0, paraFlipPct: 2.0, cfBothOkPct: 94.0, o1AccPct: 97.5, o4AccPct: 100.0, ece: 0.1036 },
    { area: "ambiguous_abstention", label: "Ambiguous Abstention", orderFlipPct: 26.0, uuidFlipPct: 12.0, paraFlipPct: 18.0, cfBothOkPct: 60.0, o1AccPct: 74.0, o4AccPct: 76.0, ece: 0.1273 },
    { area: "evidence_grounding", label: "Evidence Grounding", orderFlipPct: 0.0, uuidFlipPct: 0.0, paraFlipPct: 0.0, cfBothOkPct: 24.0, o1AccPct: 48.0, o4AccPct: 48.0, ece: 0.4109 },
    { area: "negation", label: "Negation Sensitivity", orderFlipPct: 0.0, uuidFlipPct: 28.0, paraFlipPct: 36.0, cfBothOkPct: 44.0, o1AccPct: 70.0, o4AccPct: 70.0, ece: 0.1524 },
    { area: "ordinal_scoring", label: "Ordinal Scoring", orderFlipPct: 0.0, uuidFlipPct: 24.0, paraFlipPct: 16.0, cfBothOkPct: 80.0, o1AccPct: 88.0, o4AccPct: 88.0, ece: 0.2120 },
  ],
};

export const DIAGNOSTIC_2_PACKING = [
  {
    endpoint: "herb-380m (AWS L4)",
    maxTvLeakage: "0.000017",
    localGb10MaxTv: "0.000000",
    q1ShortMs: "7.23 ms",
    q4PackedShortMs: "22.72 ms",
    q4LongSpeedup: "1.92× GPU",
    needleAt16k: "4 / 4 (100%)",
  },
  {
    endpoint: "herb-omni (AWS L4)",
    maxTvLeakage: "0.000277",
    localGb10MaxTv: "0.000000",
    q1ShortMs: "4.88 ms",
    q4PackedShortMs: "11.60 ms",
    q4LongSpeedup: "1.88× GPU",
    needleAt16k: "4 / 4 (100%)",
  },
  {
    endpoint: "herb-150m (AWS L4)",
    maxTvLeakage: "0.000287",
    localGb10MaxTv: "0.000000",
    q1ShortMs: "4.90 ms*",
    q4PackedShortMs: "12.43 ms*",
    q4LongSpeedup: "1.57× local",
    needleAt16k: "Verified",
  },
];

export interface LiveProbePreset {
  id: string;
  label: string;
  domain: string;
  stateKey: string;
  baseText: string;
  questionKey: string;
  question: {
    type: "choice";
    instructions: string;
    criteria: Record<string, string>;
  };
  paraphrasedInstructions: string;
}

export const LIVE_PROBE_PRESETS: LiveProbePreset[] = [
  {
    id: "invoice_approval",
    label: "Invoice Approval Policy",
    domain: "Invoice Processing",
    stateKey: "invoice",
    baseText:
      "Vendor: Northwind Logistics LLC. Amount: $14,850.00. PO #PO-2026-441 matches line items exactly. Signed delivery receipt attached. Approver tier limit for auto-approve is $15,000.",
    questionKey: "action",
    question: {
      type: "choice",
      instructions: "Select the policy-compliant invoice workflow action.",
      criteria: {
        auto_approve: "Auto-approve payment immediately",
        escalate_finance: "Escalate to VP Finance for manual review",
        reject_mismatch: "Reject due to PO or receipt mismatch",
      },
    },
    paraphrasedInstructions:
      "Given the invoice verification policy, which settlement action should execute?",
  },
  {
    id: "security_triage",
    label: "IAM Alert Triage",
    domain: "Security Triage",
    stateKey: "alert",
    baseText:
      "Event: IAM role assumption from unverified ASN 49812 at 03:14 UTC into production billing KMS key. MFA claim absent. Source IP not in corporate Tailscale range.",
    questionKey: "action",
    question: {
      type: "choice",
      instructions: "Choose the immediate incident response action.",
      criteria: {
        revoke_and_page: "Revoke session immediately and page on-call SOC",
        log_only: "Log as benign and continue monitoring",
        request_user_ack: "Send async Slack confirmation to account owner",
      },
    },
    paraphrasedInstructions:
      "What immediate SOC remediation step is warranted by this IAM alert?",
  },
  {
    id: "cs_routing",
    label: "Enterprise Support Routing",
    domain: "CS Routing",
    stateKey: "ticket",
    baseText:
      "Customer (Enterprise SLA, $240k ARR): Production webhook deliveries have been returning HTTP 502 for 18 minutes across eu-central. Revenue-blocking checkout flow.",
    questionKey: "action",
    question: {
      type: "choice",
      instructions: "Route this support ticket to the correct queue.",
      criteria: {
        sev1_incident: "Trigger SEV-1 incident bridge and page infrastructure",
        standard_l1: "Place in standard L1 support queue",
        billing_desk: "Route to account management / billing",
      },
    },
    paraphrasedInstructions:
      "Which support escalation queue should own this customer ticket?",
  },
];

export function interpolateRisk(points: CoveragePoint[], coveragePct: number): number {
  if (coveragePct <= points[0].coveragePct) return points[0].selectiveRisk;
  const last = points[points.length - 1];
  if (coveragePct >= last.coveragePct) return last.selectiveRisk;
  for (let i = 0; i < points.length - 1; i += 1) {
    const a = points[i];
    const b = points[i + 1];
    if (coveragePct >= a.coveragePct && coveragePct <= b.coveragePct) {
      const t = (coveragePct - a.coveragePct) / (b.coveragePct - a.coveragePct);
      return a.selectiveRisk + t * (b.selectiveRisk - a.selectiveRisk);
    }
  }
  return last.selectiveRisk;
}

export function nearestEscalation(model: WorkflowModelProfile, escalationPct: number) {
  let best = model.matchedEscalation[0];
  let bestDist = Math.abs(best.targetPct - escalationPct);
  for (const row of model.matchedEscalation) {
    const d = Math.abs(row.targetPct - escalationPct);
    if (d < bestDist) {
      best = row;
      bestDist = d;
    }
  }
  return best;
}
