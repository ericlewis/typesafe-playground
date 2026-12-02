"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type DragEvent,
} from "react";
import Link from "next/link";
import {
  Check,
  Copy,
  Crosshair,
  Eye,
  Gauge,
  Image as ImageIcon,
  Layers,
  Mic,
  Play,
  Plus,
  Route,
  ScanSearch,
  ShieldCheck,
  Sparkles,
  Tag,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { readApiKey } from "../lib/api-key";
import { recordLastTelemetry } from "../lib/herbModel";
import {
  assertUsageAvailable,
  recordUsage,
  usageContext,
} from "../lib/logUsageEntry";
import { percent } from "../lib/client";
import { RouterSignalShell } from "./RouterSignalShell";
import { SpanExtractionLab } from "./SpanExtractionLab";
import { SystemOneSpeedRace } from "./SystemOneSpeedRace";
import { WorkspaceGuide } from "./WorkspaceGuide";

type StudioMode = "single" | "dual" | "span" | "router" | "race";

type OmniAnswer =
  | { type: "noul"; noul: number }
  | {
      type: "choice";
      choice: string;
      confidence: number;
      probabilities: Record<string, number>;
    }
  | {
      type: "score";
      score: number;
      confidence: number;
      probabilities: Record<string, number>;
    }
  | {
      type: "box";
      box: { top: number; left: number; bottom: number; right: number };
      confidence: number;
    };

type OmniResponse = {
  model: string;
  answers: Record<string, OmniAnswer>;
  usage?: { input_tokens?: number; output_tokens?: number };
  _serverTiming?: string | null;
  _playgroundUsage?: {
    inputTokens: number | null;
    outputTokens: number | null;
    attempted: boolean;
    status: number;
    retryAt: string | null;
    model?: string | null;
    upstream?: string | null;
    upstreamMs?: number | null;
    cache?: string | null;
  };
};

type SamplePreset = {
  id: string;
  label: string;
  badge: string;
  stateText: string;
  questions: Record<string, unknown>;
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void;
};

type ExemplarItem = {
  key: string;
  label: string;
  file: File;
  url: string;
};

type DualPreset = {
  id: string;
  label: string;
  stateText: string;
  recommendedZoom?: boolean;
  drawScene: (ctx: CanvasRenderingContext2D, w: number, h: number) => void;
  exemplars: Array<{
    key: string;
    label: string;
    qid: string;
    instructions: string;
    draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void;
  }>;
};

const BOX_COLORS = ["#D4522A", "#1A5C48", "#2F5C91", "#C47A27", "#7D4E9E"];

function drawFlameDiamond(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.beginPath();
  ctx.moveTo(0, -r);
  ctx.lineTo(r, 0);
  ctx.lineTo(0, r);
  ctx.lineTo(-r, 0);
  ctx.closePath();
  ctx.fillStyle = "#fcfbf7";
  ctx.fill();
  ctx.lineWidth = Math.max(3, r * 0.14);
  ctx.strokeStyle = "#dc2626";
  ctx.stroke();

  // Stylized flame glyph inside diamond
  ctx.fillStyle = "#1f2d27";
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.54);
  ctx.quadraticCurveTo(r * 0.36, -r * 0.08, r * 0.2, r * 0.38);
  ctx.quadraticCurveTo(0, r * 0.22, -r * 0.22, r * 0.38);
  ctx.quadraticCurveTo(-r * 0.34, -r * 0.08, 0, -r * 0.54);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawWaterMolecule(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = "#1f2d27";
  ctx.lineWidth = Math.max(2.5, r * 0.14);
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.14);
  ctx.lineTo(-r * 0.56, r * 0.38);
  ctx.moveTo(0, -r * 0.14);
  ctx.lineTo(r * 0.56, r * 0.38);
  ctx.stroke();

  // Oxygen atom
  ctx.fillStyle = "#2563eb";
  ctx.beginPath();
  ctx.arc(0, -r * 0.16, r * 0.36, 0, Math.PI * 2);
  ctx.fill();

  // Hydrogen atoms
  ctx.fillStyle = "#60a5fa";
  ctx.beginPath();
  ctx.arc(-r * 0.56, r * 0.38, r * 0.22, 0, Math.PI * 2);
  ctx.arc(r * 0.56, r * 0.38, r * 0.22, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawBiohazardBadge(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = "#facc15";
  ctx.strokeStyle = "#1f2d27";
  ctx.lineWidth = Math.max(3, r * 0.12);
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.lineWidth = Math.max(2.5, r * 0.13);
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3 - Math.PI / 2;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * r * 0.34, Math.sin(a) * r * 0.34, r * 0.34, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = "#1f2d27";
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.14, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawBellIcon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = "#f26a41";
  ctx.beginPath();
  ctx.arc(0, -r * 0.12, r * 0.56, Math.PI, 0);
  ctx.lineTo(r * 0.72, r * 0.45);
  ctx.lineTo(-r * 0.72, r * 0.45);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#cbeb86";
  ctx.beginPath();
  ctx.arc(0, r * 0.62, r * 0.18, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawGearIcon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = "#3cd08c";
  for (let i = 0; i < 8; i++) {
    ctx.save();
    ctx.rotate((i * Math.PI) / 4);
    ctx.fillRect(-r * 0.18, -r * 0.85, r * 0.36, r * 0.32);
    ctx.restore();
  }
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.58, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#121916";
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.25, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawLabShelfScene(ctx: CanvasRenderingContext2D, w: number, h: number) {
  // Architectural laboratory tiled wall
  ctx.fillStyle = "#eef0e8";
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = "rgba(31, 45, 39, 0.08)";
  ctx.lineWidth = 1;
  for (let x = 0; x < w; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let y = 0; y < h; y += 48) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // Two oak shelves
  ctx.fillStyle = "#8a7054";
  ctx.fillRect(28, h * 0.44, w - 56, 14);
  ctx.fillRect(28, h * 0.84, w - 56, 16);

  // Top-left bottle (Acetone — carries GHS02 Flame Diamond!)
  ctx.fillStyle = "#5c3d2e";
  ctx.beginPath();
  ctx.roundRect(78, h * 0.16, 86, h * 0.28, 12);
  ctx.fill();
  ctx.fillStyle = "#3b261c";
  ctx.fillRect(104, h * 0.11, 34, 24);
  ctx.fillStyle = "#fcfbf7";
  ctx.fillRect(88, h * 0.22, 66, 62);
  drawFlameDiamond(ctx, 121, h * 0.22 + 31, 24);

  // Top-center bottle (Saline buffer)
  ctx.fillStyle = "#d9e6df";
  ctx.beginPath();
  ctx.roundRect(240, h * 0.18, 92, h * 0.26, 12);
  ctx.fill();
  ctx.fillStyle = "#1a5c48";
  ctx.fillRect(268, h * 0.13, 36, 22);
  ctx.fillStyle = "#1f2d27";
  ctx.font = "700 13px monospace";
  ctx.textAlign = "center";
  ctx.fillText("PBS 7.4", 286, h * 0.33);

  // Top-right amber reagent jar
  ctx.fillStyle = "#b46524";
  ctx.beginPath();
  ctx.roundRect(430, h * 0.17, 108, h * 0.27, 14);
  ctx.fill();
  ctx.fillStyle = "#1f2d27";
  ctx.fillRect(462, h * 0.12, 44, 22);
  ctx.fillStyle = "#f9e8e1";
  ctx.fillRect(444, h * 0.24, 80, 48);
  ctx.fillStyle = "#b46524";
  ctx.font = "700 12px monospace";
  ctx.fillText("ETHANOL", 484, h * 0.31);

  // Bottom-left beaker
  ctx.fillStyle = "#b8d9d2";
  ctx.beginPath();
  ctx.roundRect(96, h * 0.58, 94, h * 0.26, 8);
  ctx.fill();

  // Bottom-center Distilled Water Jug (carries Water Molecule badge!)
  ctx.fillStyle = "#dcebf7";
  ctx.strokeStyle = "#89b2d8";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(290, h * 0.54, 114, h * 0.3, 14);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#2563eb";
  ctx.fillRect(326, h * 0.49, 42, 22);
  ctx.fillStyle = "#fcfbf7";
  ctx.fillRect(306, h * 0.61, 82, 66);
  drawWaterMolecule(ctx, 347, h * 0.61 + 33, 25);

  // Bottom-right bottle
  ctx.fillStyle = "#3f5d4d";
  ctx.beginPath();
  ctx.roundRect(478, h * 0.57, 84, h * 0.27, 12);
  ctx.fill();
  ctx.fillStyle = "#cbeb86";
  ctx.fillRect(492, h * 0.65, 56, 36);
}

const DUAL_PRESETS: DualPreset[] = [
  {
    id: "lab-shelf",
    label: "Lab Shelf Symbols",
    stateText:
      "Laboratory supply shelf with labeled liquid bottles (<scene>). Locate each visual reference badge.",
    drawScene: drawLabShelfScene,
    exemplars: [
      {
        key: "ghs02",
        label: "GHS02 Flammable",
        qid: "locate_ghs02",
        instructions: "Locate <ghs02> inside <scene>.",
        draw: (ctx, w, h) => {
          ctx.fillStyle = "#f5f4ee";
          ctx.fillRect(0, 0, w, h);
          drawFlameDiamond(ctx, w / 2, h / 2, w * 0.38);
        },
      },
      {
        key: "water_mol",
        label: "Water Molecule",
        qid: "locate_water",
        instructions: "Where is <water_mol>?",
        draw: (ctx, w, h) => {
          ctx.fillStyle = "#f5f4ee";
          ctx.fillRect(0, 0, w, h);
          drawWaterMolecule(ctx, w / 2, h / 2, w * 0.38);
        },
      },
    ],
  },
  {
    id: "ui-hunter",
    label: "High-DPI UI Hunter",
    stateText:
      "Dark observability instrument console (<scene>). Locate the tiny toolbar icons with optional 2-stage zoom.",
    recommendedZoom: true,
    drawScene: (ctx, w, h) => {
      ctx.fillStyle = "#0b0f0d";
      ctx.fillRect(0, 0, w, h);
      // Top navigation bar
      ctx.fillStyle = "#131c18";
      ctx.fillRect(0, 0, w, 54);
      ctx.strokeStyle = "#24352c";
      ctx.strokeRect(0, 0, w, 54);
      // Left brand pill
      ctx.fillStyle = "#1a5c48";
      ctx.beginPath();
      ctx.roundRect(18, 12, 30, 30, 7);
      ctx.fill();
      ctx.fillStyle = "#eef4f0";
      ctx.font = "700 14px sans-serif";
      ctx.textAlign = "left";
      ctx.fillText("Herb Console", 58, 32);

      // Tiny alert bell & settings gear in top-right toolbar
      drawBellIcon(ctx, w - 92, 27, 15);
      drawGearIcon(ctx, w - 42, 27, 15);

      // Main telemetry cards
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = "#121916";
        ctx.strokeStyle = "#223029";
        ctx.beginPath();
        ctx.roundRect(22 + i * 204, 78, 188, 118, 10);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = "#3cd08c";
        ctx.fillRect(38 + i * 204, 152, 80 + i * 24, 10);
      }
      ctx.fillStyle = "#121916";
      ctx.strokeStyle = "#223029";
      ctx.beginPath();
      ctx.roundRect(22, 214, w - 44, 164, 10);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = "#3cd08c";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(42, 336);
      ctx.lineTo(140, 310);
      ctx.lineTo(240, 324);
      ctx.lineTo(360, 268);
      ctx.lineTo(480, 282);
      ctx.lineTo(590, 248);
      ctx.stroke();
    },
    exemplars: [
      {
        key: "bell_icon",
        label: "Alert Bell",
        qid: "locate_bell",
        instructions: "Locate <bell_icon> inside <scene>.",
        draw: (ctx, w, h) => {
          ctx.fillStyle = "#131c18";
          ctx.fillRect(0, 0, w, h);
          drawBellIcon(ctx, w / 2, h / 2, w * 0.36);
        },
      },
      {
        key: "gear_icon",
        label: "Settings Gear",
        qid: "locate_gear",
        instructions: "Locate <gear_icon> inside <scene>.",
        draw: (ctx, w, h) => {
          ctx.fillStyle = "#131c18";
          ctx.fillRect(0, 0, w, h);
          drawGearIcon(ctx, w / 2, h / 2, w * 0.36);
        },
      },
    ],
  },
  {
    id: "absent-control",
    label: "Absent-Target Control",
    stateText:
      "Laboratory shelf (<scene>) with one present symbol (<ghs02>) and one absent decoy (<biohazard>) to verify calibrated abstention.",
    drawScene: drawLabShelfScene,
    exemplars: [
      {
        key: "ghs02",
        label: "GHS02 (Present)",
        qid: "locate_ghs02",
        instructions: "Locate <ghs02> inside <scene>.",
        draw: (ctx, w, h) => {
          ctx.fillStyle = "#f5f4ee";
          ctx.fillRect(0, 0, w, h);
          drawFlameDiamond(ctx, w / 2, h / 2, w * 0.38);
        },
      },
      {
        key: "biohazard",
        label: "Biohazard (Absent)",
        qid: "locate_biohazard",
        instructions: "Locate <biohazard> inside <scene>.",
        draw: (ctx, w, h) => {
          ctx.fillStyle = "#f5f4ee";
          ctx.fillRect(0, 0, w, h);
          drawBiohazardBadge(ctx, w / 2, h / 2, w * 0.36);
        },
      },
    ],
  },
];

const SAMPLE_PRESETS: SamplePreset[] = [
  {
    id: "crossing",
    label: "Road Crossing",
    badge: "Vision + 2 Boxes",
    stateText:
      "Front dashcam frame approaching a sunlit zebra crossing with a pedestrian stepping onto the crosswalk and a red octagonal stop sign on the right curb.",
    questions: {
      must_yield: {
        type: "noul",
        instructions:
          "Should the vehicle yield because a pedestrian is on or beside the crossing?",
      },
      scene_risk: {
        type: "score",
        instructions: "How hazardous is this driving scene?",
        criteria: [
          "Clear open road",
          "Watch ahead",
          "Active crossing or stop required",
          "Immediate collision hazard",
        ],
      },
      primary_object: {
        type: "choice",
        instructions: "What is the most safety-critical element visible?",
        criteria: {
          pedestrian: "A person crossing or beside the road",
          stop_sign: "A red stop sign",
          clear_road: "An empty road",
        },
      },
      pedestrian_box: {
        type: "box",
        instructions: "Locate the pedestrian on the crosswalk.",
      },
      sign_box: {
        type: "box",
        instructions: "Locate the red stop sign on the right.",
      },
    },
    draw: (ctx, w, h) => {
      const sky = ctx.createLinearGradient(0, 0, 0, h * 0.48);
      sky.addColorStop(0, "#8eb9d9");
      sky.addColorStop(0.65, "#cde2ec");
      sky.addColorStop(1, "#efe9d8");
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h * 0.48);

      const sun = ctx.createRadialGradient(
        w * 0.22,
        h * 0.18,
        6,
        w * 0.22,
        h * 0.18,
        90,
      );
      sun.addColorStop(0, "rgba(255, 248, 224, 0.92)");
      sun.addColorStop(1, "rgba(255, 248, 224, 0)");
      ctx.fillStyle = sun;
      ctx.fillRect(0, 0, w * 0.5, h * 0.48);

      ctx.fillStyle = "#8aa58b";
      ctx.beginPath();
      ctx.moveTo(0, h * 0.48);
      ctx.quadraticCurveTo(w * 0.18, h * 0.36, w * 0.42, h * 0.45);
      ctx.quadraticCurveTo(w * 0.72, h * 0.35, w, h * 0.46);
      ctx.lineTo(w, h * 0.48);
      ctx.closePath();
      ctx.fill();

      const grass = ctx.createLinearGradient(0, h * 0.46, 0, h);
      grass.addColorStop(0, "#76996c");
      grass.addColorStop(1, "#52734d");
      ctx.fillStyle = grass;
      ctx.fillRect(0, h * 0.46, w, h * 0.54);

      ctx.fillStyle = "#d8d6c9";
      ctx.beginPath();
      ctx.moveTo(w * 0.26, h * 0.46);
      ctx.lineTo(w * 0.74, h * 0.46);
      ctx.lineTo(w * 0.98, h);
      ctx.lineTo(w * 0.02, h);
      ctx.closePath();
      ctx.fill();

      const road = ctx.createLinearGradient(0, h * 0.46, 0, h);
      road.addColorStop(0, "#4a5154");
      road.addColorStop(1, "#2f3538");
      ctx.fillStyle = road;
      ctx.beginPath();
      ctx.moveTo(w * 0.31, h * 0.46);
      ctx.lineTo(w * 0.69, h * 0.46);
      ctx.lineTo(w * 0.9, h);
      ctx.lineTo(w * 0.1, h);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = "rgba(244, 241, 228, 0.75)";
      ctx.fillRect(w * 0.496, h * 0.49, 4, h * 0.05);
      ctx.fillRect(w * 0.494, h * 0.57, 6, h * 0.07);

      ctx.fillStyle = "#f4f3ed";
      for (let i = 0; i < 6; i++) {
        const xTop = w * (0.22 + i * 0.096);
        const xBot = w * (0.185 + i * 0.106);
        ctx.beginPath();
        ctx.moveTo(xTop, h * 0.67);
        ctx.lineTo(xTop + w * 0.056, h * 0.67);
        ctx.lineTo(xBot + w * 0.068, h * 0.81);
        ctx.lineTo(xBot, h * 0.81);
        ctx.closePath();
        ctx.fill();
      }

      ctx.fillStyle = "rgba(18, 25, 22, 0.32)";
      ctx.beginPath();
      ctx.ellipse(w * 0.42, h * 0.79, 20, 6, 0, 0, Math.PI * 2);
      ctx.fill();

      const px = w * 0.42;
      const py = h * 0.52;
      ctx.fillStyle = "#1f2d27";
      ctx.fillRect(px - 10, py + 52, 8, 30);
      ctx.fillRect(px + 2, py + 52, 8, 30);
      ctx.fillStyle = "#e07a24";
      ctx.beginPath();
      ctx.roundRect(px - 15, py + 15, 30, 40, 8);
      ctx.fill();
      ctx.fillStyle = "#f4cfa8";
      ctx.beginPath();
      ctx.arc(px, py + 4, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#2b3831";
      ctx.beginPath();
      ctx.arc(px, py + 1, 11, Math.PI, Math.PI * 2);
      ctx.fill();

      const sx = w * 0.79;
      const sy = h * 0.39;
      const sr = 27;
      ctx.fillStyle = "#6e7772";
      ctx.fillRect(sx - 3.5, sy + 18, 7, h * 0.34);
      ctx.fillStyle = "rgba(18, 25, 22, 0.25)";
      ctx.beginPath();
      ctx.ellipse(sx, sy + 18 + h * 0.34, 14, 4, 0, 0, Math.PI * 2);
      ctx.fill();

      const drawOctagon = (radius: number) => {
        ctx.beginPath();
        for (let i = 0; i < 8; i++) {
          const angle = Math.PI / 8 + (i * Math.PI) / 4;
          const ox = sx + radius * Math.cos(angle);
          const oy = sy + radius * Math.sin(angle);
          if (i === 0) ctx.moveTo(ox, oy);
          else ctx.lineTo(ox, oy);
        }
        ctx.closePath();
      };
      drawOctagon(sr);
      ctx.fillStyle = "#fcfbf7";
      ctx.fill();
      drawOctagon(sr - 3);
      ctx.fillStyle = "#cc2e25";
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.font = "700 12px -apple-system, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("STOP", sx, sy + 1);
    },
  },
  {
    id: "hazard",
    label: "Control Panel",
    badge: "Alert + Box",
    stateText:
      "Industrial telemetry rack showing green nominal power bars on the left and a large glowing red warning triangle indicator on the right.",
    questions: {
      has_red_alert: {
        type: "noul",
        instructions: "Is there a prominent red warning triangle visible?",
      },
      severity: {
        type: "choice",
        instructions: "What alert color dominates the warning indicator?",
        criteria: {
          red: "Red critical alert",
          green: "Green nominal status",
          blue: "Blue info notice",
        },
      },
      alert_box: {
        type: "box",
        instructions: "Locate the red warning triangle.",
      },
    },
    draw: (ctx, w, h) => {
      ctx.fillStyle = "#0e1411";
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "#17201b";
      ctx.strokeStyle = "#2b3b32";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(22, 22, w - 44, h - 44, 12);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#101714";
      ctx.beginPath();
      ctx.roundRect(42, 44, 156, h - 88, 8);
      ctx.fill();
      ctx.fillStyle = "#8ea398";
      ctx.font = "600 10px monospace";
      ctx.textAlign = "left";
      ctx.fillText("SUBSYSTEMS · OK", 56, 68);
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = "#26362e";
        ctx.fillRect(56, 86 + i * 36, 126, 18);
        ctx.fillStyle = "#3cd08c";
        ctx.fillRect(56, 86 + i * 36, 92 + (i % 2) * 20, 18);
      }

      const glow = ctx.createRadialGradient(
        w * 0.69,
        h * 0.52,
        12,
        w * 0.69,
        h * 0.52,
        110,
      );
      glow.addColorStop(0, "rgba(220, 38, 38, 0.34)");
      glow.addColorStop(1, "rgba(220, 38, 38, 0)");
      ctx.fillStyle = glow;
      ctx.fillRect(w * 0.44, 34, w * 0.5, h - 68);

      ctx.fillStyle = "#dc2626";
      ctx.strokeStyle = "#fca5a5";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(w * 0.69, h * 0.24);
      ctx.lineTo(w * 0.85, h * 0.74);
      ctx.lineTo(w * 0.53, h * 0.74);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#ffffff";
      ctx.font = "800 54px -apple-system, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("!", w * 0.69, h * 0.57);
    },
  },
  {
    id: "desk",
    label: "Studio Desk",
    badge: "Multi-Box",
    stateText:
      "Overhead view of a warm timber studio desk with a terracotta coffee mug on the left, an open laptop in the center, and a potted green herb plant on the right.",
    questions: {
      has_plant: {
        type: "noul",
        instructions: "Is there a green potted plant on the desk?",
      },
      workspace_vibe: {
        type: "choice",
        instructions: "What kind of scene is shown?",
        criteria: {
          studio_desk: "A clean creative desk setup",
          warehouse: "An industrial warehouse floor",
          street: "An outdoor street scene",
        },
      },
      mug_box: {
        type: "box",
        instructions: "Locate the terracotta coffee mug on the left.",
      },
      plant_box: {
        type: "box",
        instructions: "Locate the potted green plant on the right.",
      },
    },
    draw: (ctx, w, h) => {
      const wood = ctx.createLinearGradient(0, 0, w, h);
      wood.addColorStop(0, "#e8dec8");
      wood.addColorStop(1, "#d6c5a3");
      ctx.fillStyle = wood;
      ctx.fillRect(0, 0, w, h);

      ctx.fillStyle = "#2b3831";
      ctx.beginPath();
      ctx.roundRect(w * 0.28, h * 0.16, w * 0.44, h * 0.68, 12);
      ctx.fill();

      ctx.fillStyle = "#d9ddd8";
      ctx.beginPath();
      ctx.roundRect(w * 0.33, h * 0.24, w * 0.34, h * 0.46, 8);
      ctx.fill();
      ctx.fillStyle = "#16211c";
      ctx.beginPath();
      ctx.roundRect(w * 0.35, h * 0.27, w * 0.3, h * 0.25, 4);
      ctx.fill();
      ctx.fillStyle = "#3cd08c";
      ctx.fillRect(w * 0.37, h * 0.31, w * 0.11, 5);
      ctx.fillStyle = "#cbeb86";
      ctx.fillRect(w * 0.37, h * 0.38, w * 0.18, 5);
      ctx.fillStyle = "#95a39b";
      ctx.fillRect(w * 0.36, h * 0.56, w * 0.28, h * 0.1);

      ctx.fillStyle = "rgba(31, 45, 39, 0.18)";
      ctx.beginPath();
      ctx.arc(w * 0.16 + 5, h * 0.58 + 5, 32, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#ca4a24";
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.arc(w * 0.16 + 26, h * 0.58, 12, -Math.PI / 2, Math.PI / 2);
      ctx.stroke();
      ctx.fillStyle = "#d4522a";
      ctx.beginPath();
      ctx.arc(w * 0.16, h * 0.58, 30, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#4d2c19";
      ctx.beginPath();
      ctx.arc(w * 0.16, h * 0.58, 22, 0, Math.PI * 2);
      ctx.fill();

      const px = w * 0.84;
      const py = h * 0.46;
      ctx.fillStyle = "rgba(31, 45, 39, 0.18)";
      ctx.beginPath();
      ctx.arc(px + 5, py + 6, 38, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#fcfbf7";
      ctx.beginPath();
      ctx.arc(px, py, 36, 0, Math.PI * 2);
      ctx.fill();
      const leaves = [
        [-14, -14, "#1a5c48"],
        [14, -12, "#287a5f"],
        [-16, 12, "#2f8c6c"],
        [12, 14, "#1a5c48"],
        [0, -2, "#3cd08c"],
      ] as const;
      for (const [dx, dy, fill] of leaves) {
        ctx.fillStyle = fill;
        ctx.beginPath();
        ctx.ellipse(px + dx, py + dy, 16, 10, dx * 0.05, 0, Math.PI * 2);
        ctx.fill();
      }
    },
  },
];

function createSynthWavBlob(freqHz: number, durationSec = 1.0): Blob {
  const sampleRate = 16000;
  const numSamples = Math.floor(sampleRate * durationSec);
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);
  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };
  writeStr(0, "RIFF");
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, numSamples * 2, true);
  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const env = Math.min(1, t * 20) * Math.min(1, (durationSec - t) * 10);
    const sample = Math.sin(2 * Math.PI * freqHz * t) * 0.35 * env;
    view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, sample)) * 32767, true);
  }
  return new Blob([buffer], { type: "audio/wav" });
}

function inferImageFormat(fileName: string, mime: string): string {
  const ext = fileName.split(".").pop()?.toLowerCase() ?? "";
  if (["png", "jpg", "jpeg", "webp", "gif", "bmp"].includes(ext)) return ext;
  if (mime.includes("jpeg") || mime.includes("jpg")) return "jpg";
  if (mime.includes("webp")) return "webp";
  if (mime.includes("gif")) return "gif";
  return "png";
}

function inferAudioFormat(fileName: string, mime: string): string {
  const ext = fileName.split(".").pop()?.toLowerCase() ?? "";
  if (["wav", "mp3", "ogg", "flac", "m4a"].includes(ext)) return ext;
  if (mime.includes("mpeg") || mime.includes("mp3")) return "mp3";
  if (mime.includes("ogg")) return "ogg";
  return "wav";
}

function renderCanvasToFile(
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  fileName: string,
  w = 640,
  h = 400,
): Promise<File | null> {
  return new Promise((resolve) => {
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (ctx) draw(ctx, canvas.width, canvas.height);
    canvas.toBlob((blob) => {
      if (!blob) {
        resolve(null);
        return;
      }
      resolve(new File([blob], fileName, { type: "image/png" }));
    }, "image/png");
  });
}

function sanitizeAssetKey(raw: string, fallback: string): string {
  const cleaned = raw
    .replace(/\.[^.]+$/, "")
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 20);
  if (!cleaned || cleaned === "scene" || cleaned === "img" || cleaned === "clip") {
    return fallback;
  }
  return cleaned;
}

export function OmniStudioLab() {
  const [mode, setMode] = useState<StudioMode>("single");
  const [activePresetId, setActivePresetId] = useState<string>(
    SAMPLE_PRESETS[0].id,
  );
  const [activeDualPresetId, setActiveDualPresetId] = useState<string>(
    DUAL_PRESETS[0].id,
  );
  const [stateText, setStateText] = useState(SAMPLE_PRESETS[0].stateText);
  const [questionsJson, setQuestionsJson] = useState(
    JSON.stringify(SAMPLE_PRESETS[0].questions, null, 2),
  );
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [exemplars, setExemplars] = useState<ExemplarItem[]>([]);
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [boxZoom, setBoxZoom] = useState(false);
  const [presenceThreshold, setPresenceThreshold] = useState(0.5);
  const [busy, setBusy] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [exemplarDragOver, setExemplarDragOver] = useState(false);
  const [hoveredBox, setHoveredBox] = useState<string | null>(null);
  const [copiedJson, setCopiedJson] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<OmniResponse | null>(null);
  const [lastRequestPreview, setLastRequestPreview] = useState<unknown>(null);
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const imgInputRef = useRef<HTMLInputElement>(null);
  const exemplarInputRef = useRef<HTMLInputElement>(null);
  const audioInputRef = useRef<HTMLInputElement>(null);
  const imageUrlRef = useRef<string | null>(null);
  const audioUrlRef = useRef<string | null>(null);
  const exemplarsRef = useRef<ExemplarItem[]>([]);
  const presetLoadSeqRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    exemplarsRef.current = exemplars;
  }, [exemplars]);

  const setPreviewImage = useCallback((file: File | null) => {
    setImageUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      const next = file ? URL.createObjectURL(file) : null;
      imageUrlRef.current = next;
      return next;
    });
    setImageFile(file);
    setResult(null);
    setHoveredBox(null);
  }, []);

  const replaceExemplars = useCallback((next: ExemplarItem[]) => {
    setExemplars((prev) => {
      for (const item of prev) URL.revokeObjectURL(item.url);
      return next;
    });
    setResult(null);
    setHoveredBox(null);
  }, []);

  const setPreviewAudio = useCallback((file: File | null) => {
    setAudioUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      const next = file ? URL.createObjectURL(file) : null;
      audioUrlRef.current = next;
      return next;
    });
    setAudioFile(file);
    setResult(null);
  }, []);

  const loadSamplePreset = useCallback(
    async (preset: SamplePreset) => {
      abortRef.current?.abort();
      const seq = ++presetLoadSeqRef.current;
      const file = await renderCanvasToFile(preset.draw, `${preset.id}.png`);
      if (!file || seq !== presetLoadSeqRef.current) return;
      setActivePresetId(preset.id);
      setPreviewImage(file);
      setStateText(preset.stateText);
      setQuestionsJson(JSON.stringify(preset.questions, null, 2));
      setError("");
    },
    [setPreviewImage],
  );

  const loadDualPreset = useCallback(
    async (preset: DualPreset) => {
      abortRef.current?.abort();
      const seq = ++presetLoadSeqRef.current;
      const sceneFile = await renderCanvasToFile(
        preset.drawScene,
        `${preset.id}-scene.png`,
        640,
        400,
      );
      if (!sceneFile || seq !== presetLoadSeqRef.current) return;
      const items: ExemplarItem[] = [];
      const questions: Record<string, unknown> = {};
      for (const ex of preset.exemplars) {
        const f = await renderCanvasToFile(ex.draw, `${ex.key}.png`, 160, 160);
        if (seq !== presetLoadSeqRef.current) {
          for (const item of items) URL.revokeObjectURL(item.url);
          return;
        }
        if (!f) continue;
        items.push({
          key: ex.key,
          label: ex.label,
          file: f,
          url: URL.createObjectURL(f),
        });
        questions[ex.qid] = {
          type: "box",
          instructions: ex.instructions,
        };
      }
      setActiveDualPresetId(preset.id);
      setBoxZoom(Boolean(preset.recommendedZoom));
      setPreviewImage(sceneFile);
      replaceExemplars(items);
      setStateText(preset.stateText);
      setQuestionsJson(JSON.stringify(questions, null, 2));
      setError("");
    },
    [setPreviewImage, replaceExemplars],
  );

  const switchMode = useCallback(
    (nextMode: StudioMode) => {
      if (nextMode === mode) return;
      abortRef.current?.abort();
      presetLoadSeqRef.current += 1;
      setMode(nextMode);
      setBusy(false);
      setResult(null);
      setHoveredBox(null);
      setError("");
      if (typeof window !== "undefined") {
        const url = new URL(window.location.href);
        if (nextMode === "single") {
          url.searchParams.delete("tab");
        } else {
          url.searchParams.set("tab", nextMode);
        }
        window.history.replaceState({}, "", url.toString());
      }
      if (nextMode === "dual") {
        void loadDualPreset(DUAL_PRESETS[0]);
      } else if (nextMode === "single") {
        replaceExemplars([]);
        setBoxZoom(false);
        void loadSamplePreset(SAMPLE_PRESETS[0]);
      }
    },
    [mode, loadDualPreset, loadSamplePreset, replaceExemplars],
  );

  useEffect(() => {
    if (typeof window === "undefined") return;
    const tab = new URLSearchParams(window.location.search).get("tab");
    if (tab === "span" || tab === "router" || tab === "race") {
      setMode(tab);
    } else if (tab === "dual") {
      setMode("dual");
      void loadDualPreset(DUAL_PRESETS[0]);
    } else {
      void loadSamplePreset(SAMPLE_PRESETS[0]);
    }
  }, [loadDualPreset, loadSamplePreset]);

  const addCustomExemplar = useCallback(
    (file: File) => {
      if (exemplarsRef.current.length >= 4) {
        setError("Attach up to 4 visual exemplars per cross-reference query.");
        return;
      }
      const existingKeys = new Set(exemplarsRef.current.map((e) => e.key));
      let key = sanitizeAssetKey(file.name, `ref_${exemplarsRef.current.length + 1}`);
      let suffix = 2;
      while (existingKeys.has(key)) {
        key = `${key.slice(0, 16)}_${suffix++}`;
      }
      const nextItem: ExemplarItem = {
        key,
        label: file.name.replace(/\.[^.]+$/, "").slice(0, 22) || key,
        file,
        url: URL.createObjectURL(file),
      };
      setExemplars((prev) => [...prev, nextItem]);
      setQuestionsJson((prevJson) => {
        try {
          const parsed = JSON.parse(prevJson) as Record<string, unknown>;
          parsed[`locate_${key}`] = {
            type: "box",
            instructions: `Locate <${key}> inside <scene>.`,
          };
          return JSON.stringify(parsed, null, 2);
        } catch {
          return prevJson;
        }
      });
      setResult(null);
      setError("");
    },
    [],
  );

  const removeExemplar = useCallback((key: string) => {
    setExemplars((prev) => {
      const target = prev.find((item) => item.key === key);
      if (target) URL.revokeObjectURL(target.url);
      return prev.filter((item) => item.key !== key);
    });
    setQuestionsJson((prevJson) => {
      try {
        const parsed = JSON.parse(prevJson) as Record<string, unknown>;
        delete parsed[`locate_${key}`];
        return JSON.stringify(parsed, null, 2);
      } catch {
        return prevJson;
      }
    });
    setResult(null);
  }, []);

  // Support clipboard image paste (Cmd/Ctrl+V) anywhere in Omni Studio.
  useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      const items = event.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.type.startsWith("image/")) {
          const file = item.getAsFile();
          if (file) {
            if (mode === "dual" && imageFile) {
              addCustomExemplar(file);
            } else {
              setActivePresetId("custom");
              setPreviewImage(file);
              setError("");
            }
            break;
          }
        }
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [mode, imageFile, setPreviewImage, addCustomExemplar]);

  // Unmount cleanup only so changing audio or scene never revokes active preview URLs.
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      if (imageUrlRef.current) URL.revokeObjectURL(imageUrlRef.current);
      if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current);
      for (const item of exemplarsRef.current) URL.revokeObjectURL(item.url);
    };
  }, []);

  function generateAudioSample(freqHz: number, label: string) {
    const blob = createSynthWavBlob(freqHz, 1.0);
    const file = new File([blob], `${label}.wav`, { type: "audio/wav" });
    setPreviewAudio(file);
    setError("");
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragOver(false);
    const file = event.dataTransfer.files?.[0];
    if (!file) return;
    if (file.type.startsWith("image/")) {
      setActivePresetId("custom");
      setPreviewImage(file);
      setError("");
    } else if (file.type.startsWith("audio/")) {
      setPreviewAudio(file);
      setError("");
    } else {
      setError("Drop an image (PNG/JPG/WebP) or audio clip (WAV/MP3/OGG).");
    }
  }

  function handleExemplarDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setExemplarDragOver(false);
    const file = event.dataTransfer.files?.[0];
    if (!file) return;
    if (file.type.startsWith("image/")) {
      addCustomExemplar(file);
    } else {
      setError("Drop an image file (PNG/JPG/WebP) to add a visual exemplar.");
    }
  }

  async function copyJsonPreview() {
    try {
      await navigator.clipboard.writeText(
        JSON.stringify({ request: lastRequestPreview, response: result }, null, 2),
      );
      setCopiedJson(true);
      setTimeout(() => setCopiedJson(false), 1800);
    } catch {}
  }

  async function runOmni() {
    setError("");
    let parsedQuestions: Record<string, unknown>;
    try {
      parsedQuestions = JSON.parse(questionsJson);
    } catch {
      setError("Questions must be valid JSON.");
      return;
    }

    const assets: Record<string, Record<string, string>> = {};
    const stateObj: Record<string, unknown> = { text: stateText.trim() };
    const form = new FormData();

    const primaryAssetKey = mode === "dual" ? "scene" : "img";
    if (imageFile) {
      assets[primaryAssetKey] = {
        type: "image",
        format: inferImageFormat(imageFile.name, imageFile.type),
        part: primaryAssetKey,
      };
      stateObj.image = { $asset: primaryAssetKey };
      form.append(primaryAssetKey, imageFile, imageFile.name);
    }
    if (mode === "dual") {
      for (const ex of exemplars) {
        assets[ex.key] = {
          type: "image",
          format: inferImageFormat(ex.file.name, ex.file.type),
          part: ex.key,
        };
        form.append(ex.key, ex.file, ex.file.name);
      }
    }
    if (audioFile) {
      assets.clip = {
        type: "audio",
        format: inferAudioFormat(audioFile.name, audioFile.type),
        part: "clip",
      };
      stateObj.audio = { $asset: "clip" };
      form.append("clip", audioFile, audioFile.name);
    }

    const reqPayload: Record<string, unknown> = {
      model: "herb-omni",
      state: Object.keys(assets).length ? stateObj : stateText.trim(),
      questions: parsedQuestions,
    };
    if (Object.keys(assets).length) reqPayload.assets = assets;
    if (mode === "dual" && boxZoom) reqPayload.box_zoom = true;
    form.append("request", JSON.stringify(reqPayload));
    setLastRequestPreview(reqPayload);

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setBusy(true);
    const started = performance.now();
    try {
      assertUsageAvailable();
      const ctx = usageContext();
      const key = readApiKey();
      const headers: Record<string, string> = {};
      if (key) headers["X-TypeSafe-API-Key"] = key;

      const resp = await fetch("/api/omni", {
        method: "POST",
        headers,
        body: form,
        signal: controller.signal,
      });
      const data = (await resp.json().catch(() => ({}))) as OmniResponse & {
        error?: string;
      };
      if (controller.signal.aborted) return;
      const elapsed = Math.round(performance.now() - started);
      setLatencyMs(elapsed);

      if (data._playgroundUsage) {
        recordLastTelemetry({
          model: data._playgroundUsage.model ?? data.model ?? "herb-omni",
          upstream:
            data._playgroundUsage.upstream ?? resp.headers.get("X-Herb-Upstream"),
          upstreamMs: data._playgroundUsage.upstreamMs ?? null,
          cache: data._playgroundUsage.cache ?? resp.headers.get("X-Herb-Cache"),
        });
        recordUsage(
          reqPayload,
          data._playgroundUsage,
          resp.ok ? "success" : "failed",
          "/api/omni",
          ctx,
          "omni-studio",
        );
      }

      if (!resp.ok) {
        throw Error(data.error || `Request failed (HTTP ${resp.status}).`);
      }
      setResult(data);
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") return;
      setError(err instanceof Error ? err.message : "Herb Omni request failed.");
    } finally {
      if (abortRef.current === controller) {
        setBusy(false);
      }
    }
  }

  const boxEntries = Object.entries(result?.answers ?? {}).filter(
    (entry): entry is [string, Extract<OmniAnswer, { type: "box" }>] =>
      entry[1]?.type === "box" && Boolean(entry[1].box),
  );
  const boxColorById = new Map<string, string>(
    boxEntries.map(([qid], idx) => [qid, BOX_COLORS[idx % BOX_COLORS.length]]),
  );

  // Map exemplar asset keys -> matching box qid (by `locate_<key>` or instruction reference)
  const exemplarToBoxQid = new Map<string, string>();
  if (mode === "dual") {
    for (const ex of exemplars) {
      const direct = boxEntries.find(([qid]) => qid === `locate_${ex.key}`);
      if (direct) {
        exemplarToBoxQid.set(ex.key, direct[0]);
      } else {
        const fuzzy = boxEntries.find(([qid]) =>
          qid.toLowerCase().includes(ex.key.toLowerCase().split("_")[0]),
        );
        if (fuzzy) exemplarToBoxQid.set(ex.key, fuzzy[0]);
      }
    }
  }

  let questionCount = 0;
  try {
    questionCount = Object.keys(JSON.parse(questionsJson) ?? {}).length;
  } catch {
    questionCount = 0;
  }

  return (
    <div className="workspace omni-studio">
      <header className="page-heading omni-hero-header">
        <div>
          <p className="eyebrow">HERB OMNI 340M · VISION, AUDIO &amp; BOX GROUNDING</p>
          <h1>
            <Eye size={22} aria-hidden="true" /> Herb Omni Studio
          </h1>
          <p className="muted">
            Evaluate single scenes, cross-reference visual exemplars, or extract calibrated{" "}
            <code>span</code> &amp; 10-signal routing decisions via{" "}
            <code>herb.ericlewis.ai/v1/systemone</code> (<code>noul</code>, <code>choice</code>,{" "}
            <code>score</code>, <code>box</code>, <code>span</code>).
          </p>
        </div>
        <WorkspaceGuide />
      </header>

      <div className="omni-mode-bar">
        <div className="omni-mode-switch" role="tablist" aria-label="Studio mode">
          <button
            type="button"
            role="tab"
            aria-selected={mode === "single"}
            className={mode === "single" ? "is-active" : ""}
            onClick={() => switchMode("single")}
          >
            Single Image
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "dual"}
            className={mode === "dual" ? "is-active" : ""}
            onClick={() => switchMode("dual")}
          >
            <Layers size={12} aria-hidden="true" /> Find Exemplar (2-Image)
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "span"}
            className={mode === "span" ? "is-active" : ""}
            onClick={() => switchMode("span")}
          >
            <Tag size={12} aria-hidden="true" /> Span Extraction
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "router"}
            className={mode === "router" ? "is-active" : ""}
            onClick={() => switchMode("router")}
          >
            <Route size={12} aria-hidden="true" /> 10-Signal Router
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "race"}
            className={mode === "race" ? "is-active" : ""}
            onClick={() => switchMode("race")}
          >
            <Gauge size={12} aria-hidden="true" /> Speed Race
          </button>
          <Link href="/reliability" prefetch={false} className="button quiet" style={{ minHeight: "30px", fontSize: "12px" }}>
            <ShieldCheck size={12} aria-hidden="true" /> Reliability &amp; Risk-Coverage
          </Link>
        </div>
      </div>

      {(mode === "span" || mode === "router" || mode === "race") ? (
        <section
          className="panel"
          aria-label={
            mode === "span"
              ? "Span extraction studio"
              : mode === "race"
                ? "System One speed race"
                : "10-signal router studio"
          }
          style={{ display: "grid", gap: "16px" }}
        >
          <div className="omni-toolbar">
            <div className="omni-step-heading">
              <span className="omni-step-num">01</span>
              <strong>
                {mode === "span"
                  ? "Span Extraction (Evidence / PII / NER / Hallucination)"
                  : mode === "race"
                    ? "System One vs. 9B LLM Speed Race"
                    : "10-Signal Router"}
              </strong>
            </div>
          </div>
          {mode === "span" ? (
            <SpanExtractionLab endpoint="/api/span" model="herb-150m" />
          ) : mode === "race" ? (
            <SystemOneSpeedRace endpoint="/api/span" />
          ) : (
            <RouterSignalShell endpoint="/api/span" model="herb-150m" />
          )}
        </section>
      ) : (
      <div className="omni-studio-grid">
        <section className="panel omni-media-panel" aria-label="Multimodal inputs">
          <div className="omni-toolbar">
            <div className="omni-step-heading">
              <span className="omni-step-num">01</span>
              <strong>Scene &amp; Media</strong>
            </div>
            <div className="omni-btn-row">
              {mode === "single"
                ? SAMPLE_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      className={`button quiet omni-preset-btn${activePresetId === preset.id ? " is-active" : ""}`}
                      onClick={() => loadSamplePreset(preset)}
                    >
                      <ImageIcon size={13} aria-hidden="true" /> {preset.label}
                    </button>
                  ))
                : DUAL_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      className={`button quiet omni-preset-btn${activeDualPresetId === preset.id ? " is-active" : ""}`}
                      onClick={() => loadDualPreset(preset)}
                    >
                      <ScanSearch size={13} aria-hidden="true" /> {preset.label}
                    </button>
                  ))}
              {mode === "single" && (
                <button
                  type="button"
                  className={`button quiet omni-preset-btn${audioFile ? " is-active" : ""}`}
                  onClick={() => generateAudioSample(880, "chime-880hz")}
                >
                  <Mic size={13} aria-hidden="true" /> Chime WAV
                </button>
              )}
              <button
                type="button"
                className="button primary omni-run-btn"
                disabled={busy}
                onClick={runOmni}
              >
                <Play size={14} aria-hidden="true" />{" "}
                {busy ? "Running herb-omni…" : "Run with herb-omni"}
              </button>
            </div>
          </div>

          <div className={mode === "dual" ? "omni-dual-stage" : ""}>
            <div
              className={`omni-drop-surface${dragOver ? " is-drag-over" : ""}${busy ? " is-scanning" : ""}`}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={handleDrop}
            >
              {mode === "dual" && (
                <div className="omni-stage-meta">
                  <span>
                    TARGET SCENE <code>&lt;scene&gt;</code>
                  </span>
                  <label className="omni-zoom-toggle">
                    <input
                      type="checkbox"
                      checked={boxZoom}
                      onChange={(e) => setBoxZoom(e.target.checked)}
                    />
                    <span>High-DPI 2x Zoom</span>
                  </label>
                </div>
              )}
              {imageUrl ? (
                <div className="omni-canvas-stage">
                  <img src={imageUrl} alt="Uploaded multimodal input" />
                  {busy && <div className="omni-scan-beam" aria-hidden="true" />}
                  {boxEntries.length > 0 && (
                    <div
                      className="omni-box-layer"
                      aria-label="Bounding box predictions"
                    >
                      {boxEntries.map(([qid, ans], idx) => {
                        const color = boxColorById.get(qid) ?? BOX_COLORS[0];
                        const isPresent = ans.confidence >= presenceThreshold;
                        const isHot = hoveredBox === qid;
                        const isDim = hoveredBox !== null && !isHot;
                        if (!isPresent && !isHot) return null;
                        const left = Math.max(0, Math.min(100, ans.box.left * 100));
                        const top = Math.max(0, Math.min(100, ans.box.top * 100));
                        const width = Math.max(
                          2,
                          Math.min(100 - left, (ans.box.right - ans.box.left) * 100),
                        );
                        const height = Math.max(
                          2,
                          Math.min(100 - top, (ans.box.bottom - ans.box.top) * 100),
                        );
                        const labelInside = top < 11;
                        return (
                          <div
                            key={qid}
                            className={`omni-reticle${isHot ? " is-hot" : ""}${isDim ? " is-dim" : ""}${!isPresent ? " is-ghost" : ""}`}
                            style={
                              {
                                left: `${left}%`,
                                top: `${top}%`,
                                width: `${width}%`,
                                height: `${height}%`,
                                "--box-color": color,
                                animationDelay: `${idx * 70}ms`,
                              } as CSSProperties
                            }
                            onMouseEnter={() => setHoveredBox(qid)}
                            onMouseLeave={() => setHoveredBox(null)}
                          >
                            <span
                              className={`omni-reticle-tag${labelInside ? " is-inside" : ""}`}
                            >
                              <Crosshair size={10} aria-hidden="true" />
                              <span>{isPresent ? qid : `${qid} (suppressed)`}</span>
                              <b>{Math.round(ans.confidence * 100)}%</b>
                            </span>
                            <i className="corner tl" aria-hidden="true" />
                            <i className="corner tr" aria-hidden="true" />
                            <i className="corner bl" aria-hidden="true" />
                            <i className="corner br" aria-hidden="true" />
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : (
                <div className="omni-empty-stage">
                  <ImageIcon size={28} aria-hidden="true" />
                  <p>
                    Drop or paste an image (<code>⌘V</code>), or pick a sample scene
                    above to localize objects.
                  </p>
                </div>
              )}
            </div>

            {mode === "dual" && (
              <aside
                className={`omni-exemplar-dock${exemplarDragOver ? " is-drag-over" : ""}`}
                aria-label="Visual query exemplars"
                onDragOver={(e) => {
                  e.preventDefault();
                  setExemplarDragOver(true);
                }}
                onDragLeave={() => setExemplarDragOver(false)}
                onDrop={handleExemplarDrop}
              >
                <div className="omni-stage-meta">
                  <span>VISUAL EXEMPLARS</span>
                  <span className="omni-q-count">{exemplars.length}/4</span>
                </div>
                <div className="omni-exemplar-list">
                  {exemplars.map((ex, idx) => {
                    const qid = exemplarToBoxQid.get(ex.key);
                    const boxAns = qid ? result?.answers?.[qid] : undefined;
                    const color =
                      (qid && boxColorById.get(qid)) ||
                      BOX_COLORS[idx % BOX_COLORS.length];
                    const isHot = Boolean(qid && hoveredBox === qid);
                    const conf =
                      boxAns && boxAns.type === "box" ? boxAns.confidence : null;
                    const isPresent = conf != null && conf >= presenceThreshold;
                    return (
                      <div
                        key={ex.key}
                        className={`omni-exemplar-card${isHot ? " is-hot" : ""}`}
                        style={{ "--box-color": color } as CSSProperties}
                        onMouseEnter={() => {
                          if (qid) setHoveredBox(qid);
                        }}
                        onMouseLeave={() => {
                          if (qid) setHoveredBox(null);
                        }}
                      >
                        <img src={ex.url} alt={ex.label} />
                        <div className="omni-exemplar-info">
                          <div className="omni-exemplar-top">
                            <span className="omni-box-swatch" aria-hidden="true" />
                            <code>&lt;{ex.key}&gt;</code>
                            <button
                              type="button"
                              className="omni-exemplar-rm"
                              aria-label={`Remove ${ex.key}`}
                              onClick={() => removeExemplar(ex.key)}
                            >
                              <X size={12} />
                            </button>
                          </div>
                          <span className="omni-exemplar-lbl">{ex.label}</span>
                          {conf != null && (
                            <span
                              className={`omni-presence-badge${isPresent ? " is-present" : " is-absent"}`}
                            >
                              {isPresent
                                ? `Located · ${Math.round(conf * 100)}%`
                                : `Not in scene · ${Math.round(conf * 100)}%`}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                  {exemplars.length < 4 && (
                    <button
                      type="button"
                      className="omni-exemplar-add"
                      onClick={() => exemplarInputRef.current?.click()}
                    >
                      <Plus size={15} aria-hidden="true" />
                      <span>Add exemplar crop</span>
                    </button>
                  )}
                </div>
                <input
                  ref={exemplarInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  hidden
                  onChange={(e) => {
                    const f = e.target.files?.[0] ?? null;
                    if (f) addCustomExemplar(f);
                    e.target.value = "";
                  }}
                />
              </aside>
            )}
          </div>

          <div className="omni-upload-row">
            <input
              ref={imgInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0] ?? null;
                if (f) {
                  setActivePresetId("custom");
                  setPreviewImage(f);
                }
                e.target.value = "";
              }}
            />
            <button
              type="button"
              className="button"
              onClick={() => imgInputRef.current?.click()}
            >
              <Upload size={14} aria-hidden="true" />{" "}
              {imageFile
                ? `${mode === "dual" ? "Scene" : "Image"}: ${imageFile.name}`
                : mode === "dual"
                  ? "Upload scene"
                  : "Upload image"}
            </button>
            {imageFile && (
              <button
                type="button"
                className="button quiet"
                aria-label="Remove image"
                onClick={() => setPreviewImage(null)}
              >
                <Trash2 size={14} />
              </button>
            )}

            <input
              ref={audioInputRef}
              type="file"
              accept="audio/wav,audio/mpeg,audio/ogg,audio/flac"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0] ?? null;
                if (f) setPreviewAudio(f);
                e.target.value = "";
              }}
            />
            <button
              type="button"
              className="button"
              onClick={() => audioInputRef.current?.click()}
            >
              <Mic size={14} aria-hidden="true" />{" "}
              {audioFile ? `Audio: ${audioFile.name}` : "Upload audio"}
            </button>
            {audioFile && (
              <button
                type="button"
                className="button quiet"
                aria-label="Remove audio"
                onClick={() => setPreviewAudio(null)}
              >
                <Trash2 size={14} />
              </button>
            )}
            <span className="omni-drop-hint">
              {mode === "dual"
                ? "Drop scene left · drop exemplar right (or ⌘V)"
                : "Tip: Drag & drop or paste (⌘V) any photo"}
            </span>
          </div>

          {audioUrl && (
            <div className="omni-audio-bar">
              <span className="omni-audio-pill">
                <Mic size={12} aria-hidden="true" /> {audioFile?.name}
              </span>
              <audio controls src={audioUrl} />
            </div>
          )}

          <label className="omni-field">
            <span>Scene context</span>
            <textarea
              rows={2}
              value={stateText}
              onChange={(e) => setStateText(e.target.value)}
            />
          </label>

          <details className="omni-questions-editor">
            <summary>
              <span>
                Typed questions schema{" "}
                <small className="omni-q-count">{questionCount} questions</small>
              </span>
              <span className="omni-q-types">noul · choice · score · box</span>
            </summary>
            <label className="omni-field">
              <span className="sr-only">
                Typed questions JSON (noul, choice, score, box)
              </span>
              <textarea
                rows={9}
                className="mono"
                value={questionsJson}
                onChange={(e) => setQuestionsJson(e.target.value)}
              />
            </label>
          </details>

          {error && (
            <div className="omni-actions">
              <span className="omni-error" role="alert">
                {error}
              </span>
            </div>
          )}
        </section>

        <section className="panel omni-results-panel" aria-label="Model results">
          <div className="omni-toolbar">
            <div className="omni-step-heading">
              <span className="omni-step-num">02</span>
              <strong>Typed Judgments &amp; Telemetry</strong>
            </div>
            {result && (
              <span className="herb-telemetry-pill is-live">
                <i className="herb-live-dot" aria-hidden="true" />
                {[
                  result.model,
                  latencyMs != null ? `${latencyMs}ms e2e` : null,
                  result._playgroundUsage?.upstreamMs != null
                    ? `${result._playgroundUsage.upstreamMs}ms gpu/up`
                    : null,
                  result._playgroundUsage?.cache,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            )}
          </div>

          {result?._serverTiming && (
            <div className="omni-timing">
              <span>Server-Timing</span>
              <code>{result._serverTiming}</code>
            </div>
          )}

          {boxEntries.length > 0 && (
            <div className="omni-threshold-bar">
              <label htmlFor="omni-presence-threshold">
                <span>Box presence threshold (zero API calls)</span>
                <strong>{Math.round(presenceThreshold * 100)}%</strong>
              </label>
              <input
                id="omni-presence-threshold"
                type="range"
                min={0.1}
                max={0.95}
                step={0.05}
                value={presenceThreshold}
                onChange={(e) => setPresenceThreshold(Number(e.target.value))}
              />
            </div>
          )}

          {!result ? (
            <div className="omni-ready-card">
              <Sparkles size={20} aria-hidden="true" />
              <div>
                <strong>
                  {mode === "dual"
                    ? "Ready for dual-image exemplar grounding"
                    : "Ready for live multimodal inference"}
                </strong>
                <p className="muted">
                  {mode === "dual"
                    ? `Target <scene> + ${exemplars.length} visual exemplar${exemplars.length === 1 ? "" : "s"} loaded. Click Run with herb-omni to localize each reference inside the scene.`
                    : `Scene loaded with ${questionCount} parallel typed questions. Click Run with herb-omni to watch calibrated probabilities and bounding reticles snap into place.`}
                </p>
              </div>
            </div>
          ) : (
            <div className="omni-answer-list">
              {Object.entries(result.answers).map(([qid, ans]) => {
                const boxColor = boxColorById.get(qid);
                const isHot = hoveredBox === qid;
                const isAbsentBox =
                  ans.type === "box" && ans.confidence < presenceThreshold;
                return (
                  <article
                    key={qid}
                    className={`omni-answer-card omni-type-${ans.type}${isHot ? " is-hot" : ""}${isAbsentBox ? " is-absent" : ""}`}
                    style={
                      boxColor
                        ? ({ "--box-color": boxColor } as CSSProperties)
                        : undefined
                    }
                    onMouseEnter={() => {
                      if (ans.type === "box") setHoveredBox(qid);
                    }}
                    onMouseLeave={() => {
                      if (ans.type === "box") setHoveredBox(null);
                    }}
                  >
                    <div className="omni-answer-head">
                      <strong>{qid}</strong>
                      <span className={`omni-prim-tag is-${ans.type}`}>
                        {ans.type.toUpperCase()}
                      </span>
                    </div>

                    {ans.type === "noul" && (
                      <div className="omni-noul-meter">
                        <div className="omni-meter-row">
                          <span>Probability yes</span>
                          <strong>{percent(ans.noul)}</strong>
                        </div>
                        <div className="omni-bar-track">
                          <i className="omni-bar-midline" aria-hidden="true" />
                          <span
                            className="omni-bar-fill is-noul"
                            style={{ width: `${Math.round(ans.noul * 100)}%` }}
                          />
                        </div>
                      </div>
                    )}

                    {ans.type === "choice" && (
                      <div className="omni-choice-block">
                        <div className="omni-meter-row">
                          <strong>{ans.choice}</strong>
                          <span className="omni-conf-chip">
                            {percent(ans.confidence)} conf
                          </span>
                        </div>
                        <div className="omni-dist-bars">
                          {Object.entries(ans.probabilities)
                            .sort((a, b) => b[1] - a[1])
                            .map(([k, p]) => (
                              <div
                                key={k}
                                className={`omni-dist-row${k === ans.choice ? " is-winner" : ""}`}
                              >
                                <span className="omni-dist-key">{k}</span>
                                <span className="omni-bar-track">
                                  <span
                                    className="omni-bar-fill is-choice"
                                    style={{ width: `${Math.round(p * 100)}%` }}
                                  />
                                </span>
                                <span className="omni-dist-val">{percent(p)}</span>
                              </div>
                            ))}
                        </div>
                      </div>
                    )}

                    {ans.type === "score" && (
                      <div className="omni-score-block">
                        <div className="omni-meter-row">
                          <strong>Score {ans.score.toFixed(2)}</strong>
                          <span className="omni-conf-chip">
                            {percent(ans.confidence)} conf
                          </span>
                        </div>
                        <div className="omni-bar-track">
                          <span
                            className="omni-bar-fill is-score"
                            style={{
                              width: `${Math.min(100, Math.max(4, Math.round((ans.score / 3) * 100)))}%`,
                            }}
                          />
                        </div>
                      </div>
                    )}

                    {ans.type === "box" &&
                      (isAbsentBox ? (
                        <div className="omni-box-readout">
                          <span className="omni-presence-badge is-absent">
                            NOT FOUND IN SCENE · {percent(ans.confidence)} conf
                          </span>
                          <span className="omni-conf-chip">
                            hover to preview ghost box
                          </span>
                        </div>
                      ) : (
                        <div className="omni-box-readout">
                          <span className="omni-box-swatch" aria-hidden="true" />
                          <code>
                            [{ans.box.left.toFixed(2)}, {ans.box.top.toFixed(2)} →{" "}
                            {ans.box.right.toFixed(2)}, {ans.box.bottom.toFixed(2)}]
                          </code>
                          <span className="omni-conf-chip">
                            {percent(ans.confidence)} conf
                          </span>
                        </div>
                      ))}
                  </article>
                );
              })}
            </div>
          )}

          <details className="omni-inspector">
            <summary>
              <span>Inspect request &amp; response JSON</span>
              {result && (
                <button
                  type="button"
                  className="omni-copy-btn"
                  onClick={(e) => {
                    e.preventDefault();
                    copyJsonPreview();
                  }}
                >
                  {copiedJson ? <Check size={12} /> : <Copy size={12} />}{" "}
                  {copiedJson ? "Copied" : "Copy"}
                </button>
              )}
            </summary>
            <pre>
              {JSON.stringify(
                { request: lastRequestPreview, response: result },
                null,
                2,
              )}
            </pre>
          </details>
        </section>
      </div>
      )}
    </div>
  );
}
