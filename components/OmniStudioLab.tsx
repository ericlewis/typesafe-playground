"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type DragEvent,
} from "react";
import {
  Check,
  Copy,
  Crosshair,
  Eye,
  Image as ImageIcon,
  Mic,
  Play,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import { readApiKey } from "../lib/api-key";
import { recordLastTelemetry } from "../lib/herbModel";
import {
  assertUsageAvailable,
  recordUsage,
  usageContext,
} from "../lib/logUsageEntry";
import { percent } from "../lib/client";
import { WorkspaceGuide } from "./WorkspaceGuide";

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

const BOX_COLORS = ["#D4522A", "#1A5C48", "#2F5C91", "#C47A27", "#7D4E9E"];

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
      // Warm late-afternoon sky gradient
      const sky = ctx.createLinearGradient(0, 0, 0, h * 0.48);
      sky.addColorStop(0, "#8eb9d9");
      sky.addColorStop(0.65, "#cde2ec");
      sky.addColorStop(1, "#efe9d8");
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h * 0.48);

      // Soft sun glow & distant hills
      const sun = ctx.createRadialGradient(w * 0.22, h * 0.18, 6, w * 0.22, h * 0.18, 90);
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

      // Botanical green verges
      const grass = ctx.createLinearGradient(0, h * 0.46, 0, h);
      grass.addColorStop(0, "#76996c");
      grass.addColorStop(1, "#52734d");
      ctx.fillStyle = grass;
      ctx.fillRect(0, h * 0.46, w, h * 0.54);

      // Sidewalks & curb
      ctx.fillStyle = "#d8d6c9";
      ctx.beginPath();
      ctx.moveTo(w * 0.26, h * 0.46);
      ctx.lineTo(w * 0.74, h * 0.46);
      ctx.lineTo(w * 0.98, h);
      ctx.lineTo(w * 0.02, h);
      ctx.closePath();
      ctx.fill();

      // Asphalt roadway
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

      // Center dashed markings
      ctx.fillStyle = "rgba(244, 241, 228, 0.75)";
      ctx.fillRect(w * 0.496, h * 0.49, 4, h * 0.05);
      ctx.fillRect(w * 0.494, h * 0.57, 6, h * 0.07);

      // Perspective zebra stripes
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

      // Pedestrian ground shadow
      ctx.fillStyle = "rgba(18, 25, 22, 0.32)";
      ctx.beginPath();
      ctx.ellipse(w * 0.42, h * 0.79, 20, 6, 0, 0, Math.PI * 2);
      ctx.fill();

      // Pedestrian figure (high-contrast jacket & walking stride)
      const px = w * 0.42;
      const py = h * 0.52;
      ctx.fillStyle = "#1f2d27";
      ctx.fillRect(px - 10, py + 52, 8, 30);
      ctx.fillRect(px + 2, py + 52, 8, 30);
      ctx.fillStyle = "#e07a24"; // Warm amber coat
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

      // Red octagonal STOP sign on right curb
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
          const angle = (Math.PI / 8) + (i * Math.PI) / 4;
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
      // Rack bezel
      ctx.fillStyle = "#17201b";
      ctx.strokeStyle = "#2b3b32";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(22, 22, w - 44, h - 44, 12);
      ctx.fill();
      ctx.stroke();

      // Left nominal status column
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

      // Right critical warning panel with red glow
      const glow = ctx.createRadialGradient(w * 0.69, h * 0.52, 12, w * 0.69, h * 0.52, 110);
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
      // Warm architectural timber tabletop
      const wood = ctx.createLinearGradient(0, 0, w, h);
      wood.addColorStop(0, "#e8dec8");
      wood.addColorStop(1, "#d6c5a3");
      ctx.fillStyle = wood;
      ctx.fillRect(0, 0, w, h);

      // Subtle desk mat
      ctx.fillStyle = "#2b3831";
      ctx.beginPath();
      ctx.roundRect(w * 0.28, h * 0.16, w * 0.44, h * 0.68, 12);
      ctx.fill();

      // Laptop center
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

      // Terracotta coffee mug on left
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

      // Potted green herb plant on right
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

function renderPresetToFile(preset: SamplePreset): Promise<File | null> {
  return new Promise((resolve) => {
    const canvas = document.createElement("canvas");
    canvas.width = 640;
    canvas.height = 400;
    const ctx = canvas.getContext("2d");
    if (ctx) preset.draw(ctx, canvas.width, canvas.height);
    canvas.toBlob((blob) => {
      if (!blob) {
        resolve(null);
        return;
      }
      resolve(new File([blob], `${preset.id}.png`, { type: "image/png" }));
    }, "image/png");
  });
}

export function OmniStudioLab() {
  const [activePresetId, setActivePresetId] = useState<string>(SAMPLE_PRESETS[0].id);
  const [stateText, setStateText] = useState(SAMPLE_PRESETS[0].stateText);
  const [questionsJson, setQuestionsJson] = useState(
    JSON.stringify(SAMPLE_PRESETS[0].questions, null, 2),
  );
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [hoveredBox, setHoveredBox] = useState<string | null>(null);
  const [copiedJson, setCopiedJson] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<OmniResponse | null>(null);
  const [lastRequestPreview, setLastRequestPreview] = useState<unknown>(null);
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const imgInputRef = useRef<HTMLInputElement>(null);
  const audioInputRef = useRef<HTMLInputElement>(null);

  const setPreviewImage = useCallback((file: File | null) => {
    setImageUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return file ? URL.createObjectURL(file) : null;
    });
    setImageFile(file);
    setResult(null);
    setHoveredBox(null);
  }, []);

  const setPreviewAudio = useCallback((file: File | null) => {
    setAudioUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return file ? URL.createObjectURL(file) : null;
    });
    setAudioFile(file);
    setResult(null);
  }, []);

  const loadSamplePreset = useCallback(
    async (preset: SamplePreset) => {
      const file = await renderPresetToFile(preset);
      if (!file) return;
      setActivePresetId(preset.id);
      setPreviewImage(file);
      setStateText(preset.stateText);
      setQuestionsJson(JSON.stringify(preset.questions, null, 2));
      setError("");
    },
    [setPreviewImage],
  );

  // Auto-load the flagship Road Crossing scene on first paint so visitors
  // can hit "Run with herb-omni" in one click without facing an empty dropzone.
  useEffect(() => {
    let cancelled = false;
    renderPresetToFile(SAMPLE_PRESETS[0]).then((file) => {
      if (cancelled || !file) return;
      setImageUrl((prev) => {
        if (prev) return prev;
        return URL.createObjectURL(file);
      });
      setImageFile((prev) => prev ?? file);
    });
    return () => {
      cancelled = true;
    };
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
            setActivePresetId("custom");
            setPreviewImage(file);
            setError("");
            break;
          }
        }
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [setPreviewImage]);

  useEffect(() => {
    return () => {
      if (imageUrl) URL.revokeObjectURL(imageUrl);
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    };
  }, [imageUrl, audioUrl]);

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

    if (imageFile) {
      assets.img = {
        type: "image",
        format: inferImageFormat(imageFile.name, imageFile.type),
        part: "img",
      };
      stateObj.image = { $asset: "img" };
      form.append("img", imageFile, imageFile.name);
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
    form.append("request", JSON.stringify(reqPayload));
    setLastRequestPreview(reqPayload);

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
      });
      const data = (await resp.json().catch(() => ({}))) as OmniResponse & {
        error?: string;
      };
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
      setError(err instanceof Error ? err.message : "Herb Omni request failed.");
    } finally {
      setBusy(false);
    }
  }

  const boxEntries = Object.entries(result?.answers ?? {}).filter(
    (entry): entry is [string, Extract<OmniAnswer, { type: "box" }>] =>
      entry[1]?.type === "box" && Boolean(entry[1].box),
  );
  const boxColorById = new Map<string, string>(
    boxEntries.map(([qid], idx) => [qid, BOX_COLORS[idx % BOX_COLORS.length]]),
  );

  let questionCount = 0;
  try {
    questionCount = Object.keys(JSON.parse(questionsJson) ?? {}).length;
  } catch {
    questionCount = 0;
  }

  return (
    <div className="workspace omni-studio">
      <header className="workspace-header omni-hero-header">
        <div>
          <p className="eyebrow">HERB OMNI 340M · VISION, AUDIO &amp; BOX GROUNDING</p>
          <h1>
            <Eye size={22} aria-hidden="true" /> Herb Omni Studio
          </h1>
          <p className="muted">
            Evaluate images and audio in ~5ms GPU via{" "}
            <code>herb.ericlewis.ai/v1/systemone</code> with calibrated{" "}
            <code>noul</code>, <code>choice</code>, <code>score</code>, and{" "}
            <code>box</code> localization.
          </p>
        </div>
        <WorkspaceGuide />
      </header>

      <div className="omni-studio-grid">
        <section className="panel omni-media-panel" aria-label="Multimodal inputs">
          <div className="omni-toolbar">
            <div className="omni-step-heading">
              <span className="omni-step-num">01</span>
              <strong>Scene &amp; Media</strong>
            </div>
            <div className="omni-btn-row">
              {SAMPLE_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  className={`button quiet omni-preset-btn${activePresetId === preset.id ? " is-active" : ""}`}
                  onClick={() => loadSamplePreset(preset)}
                >
                  <ImageIcon size={13} aria-hidden="true" /> {preset.label}
                </button>
              ))}
              <button
                type="button"
                className={`button quiet omni-preset-btn${audioFile ? " is-active" : ""}`}
                onClick={() => generateAudioSample(880, "chime-880hz")}
              >
                <Mic size={13} aria-hidden="true" /> Chime WAV
              </button>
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

          <div
            className={`omni-drop-surface${dragOver ? " is-drag-over" : ""}${busy ? " is-scanning" : ""}`}
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={handleDrop}
          >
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
                      const isHot = hoveredBox === qid;
                      const isDim = hoveredBox !== null && !isHot;
                      const labelInside = top < 11;
                      return (
                        <div
                          key={qid}
                          className={`omni-reticle${isHot ? " is-hot" : ""}${isDim ? " is-dim" : ""}`}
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
                            <span>{qid}</span>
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
              }}
            />
            <button
              type="button"
              className="button"
              onClick={() => imgInputRef.current?.click()}
            >
              <Upload size={14} aria-hidden="true" />{" "}
              {imageFile ? `Image: ${imageFile.name}` : "Upload image"}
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
            <span className="omni-drop-hint">Tip: Drag &amp; drop or paste (⌘V) any photo</span>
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
              <span className="sr-only">Typed questions JSON (noul, choice, score, box)</span>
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

          {!result ? (
            <div className="omni-ready-card">
              <Sparkles size={20} aria-hidden="true" />
              <div>
                <strong>Ready for live multimodal inference</strong>
                <p className="muted">
                  Scene loaded with {questionCount} parallel typed questions. Click{" "}
                  <strong>Run with herb-omni</strong> to watch calibrated probabilities
                  and bounding reticles snap into place.
                </p>
              </div>
            </div>
          ) : (
            <div className="omni-answer-list">
              {Object.entries(result.answers).map(([qid, ans]) => {
                const boxColor = boxColorById.get(qid);
                const isHot = hoveredBox === qid;
                return (
                  <article
                    key={qid}
                    className={`omni-answer-card omni-type-${ans.type}${isHot ? " is-hot" : ""}`}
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

                    {ans.type === "box" && (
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
                    )}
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
    </div>
  );
}
