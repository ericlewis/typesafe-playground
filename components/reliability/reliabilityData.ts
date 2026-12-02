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
    choices: Record<string, string>;
  };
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
      choices: {
        auto_approve: "Auto-approve payment immediately",
        escalate_finance: "Escalate to VP Finance for manual review",
        reject_mismatch: "Reject due to PO or receipt mismatch",
      },
    },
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
      choices: {
        revoke_and_page: "Revoke session immediately and page on-call SOC",
        log_only: "Log as benign and continue monitoring",
        request_user_ack: "Send async Slack confirmation to account owner",
      },
    },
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
      choices: {
        sev1_incident: "Trigger SEV-1 incident bridge and page infrastructure",
        standard_l1: "Place in standard L1 support queue",
        billing_desk: "Route to account management / billing",
      },
    },
  },
];
