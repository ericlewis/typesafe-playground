"use client";

import { useEffect, useRef, useState } from "react";
import { Eye, Image as ImageIcon, Mic, Play, Trash2, Upload } from "lucide-react";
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
  stateText: string;
  questions: Record<string, unknown>;
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void;
};

const BOX_COLORS = ["#0A84FF", "#30D158", "#FF9F0A", "#BF5AF2", "#FF453A"];

const SAMPLE_PRESETS: SamplePreset[] = [
  {
    id: "crossing",
    label: "Road Crossing Scene",
    stateText:
      "Front dashcam frame approaching a zebra crossing with a red stop sign and a pedestrian.",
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
      // Sky & grass
      ctx.fillStyle = "#b7d9f7";
      ctx.fillRect(0, 0, w, h * 0.45);
      ctx.fillStyle = "#6c9e58";
      ctx.fillRect(0, h * 0.45, w, h * 0.55);
      // Road perspective trapezoid
      ctx.fillStyle = "#41454a";
      ctx.beginPath();
      ctx.moveTo(w * 0.32, h * 0.45);
      ctx.lineTo(w * 0.68, h * 0.45);
      ctx.lineTo(w * 0.9, h);
      ctx.lineTo(w * 0.1, h);
      ctx.closePath();
      ctx.fill();
      // Zebra stripes
      ctx.fillStyle = "#f4f4f0";
      for (let i = 0; i < 6; i++) {
        ctx.fillRect(w * (0.2 + i * 0.1), h * 0.68, w * 0.06, h * 0.12);
      }
      // Pedestrian figure in center-left of crosswalk
      ctx.fillStyle = "#ff9f0a";
      ctx.beginPath();
      ctx.arc(w * 0.42, h * 0.56, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#1d4ed8";
      ctx.fillRect(w * 0.42 - 12, h * 0.56 + 13, 24, 38);
      ctx.fillStyle = "#1e293b";
      ctx.fillRect(w * 0.42 - 10, h * 0.56 + 51, 8, 28);
      ctx.fillRect(w * 0.42 + 2, h * 0.56 + 51, 8, 28);
      // Red stop sign on right
      ctx.fillStyle = "#6b7280";
      ctx.fillRect(w * 0.78 - 3, h * 0.44, 6, 85);
      ctx.fillStyle = "#dc2626";
      ctx.beginPath();
      ctx.arc(w * 0.78, h * 0.4, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 12px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("STOP", w * 0.78, h * 0.415);
    },
  },
  {
    id: "hazard",
    label: "Red Hazard Alert",
    stateText: "Inspect the industrial status board for a red warning indicator.",
    questions: {
      has_red_alert: {
        type: "noul",
        instructions: "Is there a prominent red warning triangle visible?",
      },
      severity: {
        type: "choice",
        instructions: "What alert color dominates the board?",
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
      ctx.fillStyle = "#18181b";
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "#27272a";
      ctx.fillRect(24, 24, w - 48, h - 48);
      ctx.fillStyle = "#22c55e";
      ctx.fillRect(46, 54, 110, 26);
      ctx.fillStyle = "#dc2626";
      ctx.beginPath();
      ctx.moveTo(w * 0.65, h * 0.25);
      ctx.lineTo(w * 0.82, h * 0.72);
      ctx.lineTo(w * 0.48, h * 0.72);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 42px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("!", w * 0.65, h * 0.62);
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

export function OmniStudioLab() {
  const [stateText, setStateText] = useState(SAMPLE_PRESETS[0].stateText);
  const [questionsJson, setQuestionsJson] = useState(
    JSON.stringify(SAMPLE_PRESETS[0].questions, null, 2),
  );
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<OmniResponse | null>(null);
  const [lastRequestPreview, setLastRequestPreview] = useState<unknown>(null);
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const imgInputRef = useRef<HTMLInputElement>(null);
  const audioInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      if (imageUrl) URL.revokeObjectURL(imageUrl);
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    };
  }, [imageUrl, audioUrl]);

  function setPreviewImage(file: File | null) {
    setImageUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return file ? URL.createObjectURL(file) : null;
    });
    setImageFile(file);
    setResult(null);
  }

  function setPreviewAudio(file: File | null) {
    setAudioUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return file ? URL.createObjectURL(file) : null;
    });
    setAudioFile(file);
    setResult(null);
  }

  function loadSamplePreset(preset: SamplePreset) {
    const canvas = document.createElement("canvas");
    canvas.width = 480;
    canvas.height = 300;
    const ctx = canvas.getContext("2d");
    if (ctx) preset.draw(ctx, canvas.width, canvas.height);
    canvas.toBlob((blob) => {
      if (!blob) return;
      const file = new File([blob], `${preset.id}.png`, { type: "image/png" });
      setPreviewImage(file);
      setStateText(preset.stateText);
      setQuestionsJson(JSON.stringify(preset.questions, null, 2));
      setError("");
    }, "image/png");
  }

  function generateAudioSample(freqHz: number, label: string) {
    const blob = createSynthWavBlob(freqHz, 1.0);
    const file = new File([blob], `${label}.wav`, { type: "audio/wav" });
    setPreviewAudio(file);
    setError("");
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
          upstream: data._playgroundUsage.upstream ?? resp.headers.get("X-Herb-Upstream"),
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

  return (
    <div className="workspace omni-studio">
      <header className="workspace-header">
        <div>
          <p className="eyebrow">HERB OMNI 340M · MULTIMODAL</p>
          <h1>
            <Eye size={22} aria-hidden="true" /> Herb Omni Studio
          </h1>
          <p className="muted">
            Evaluate images and audio via <code>herb.ericlewis.ai/v1/systemone</code>{" "}
            with typed <code>noul</code>, <code>choice</code>, <code>score</code>, and{" "}
            <code>box</code> localization.
          </p>
        </div>
        <WorkspaceGuide />
      </header>

      <div className="omni-studio-grid">
        <section className="panel omni-media-panel" aria-label="Multimodal inputs">
          <div className="omni-toolbar">
            <strong>1. Media &amp; Samples</strong>
            <div className="omni-btn-row">
              {SAMPLE_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  className="button quiet"
                  onClick={() => loadSamplePreset(preset)}
                >
                  <ImageIcon size={14} aria-hidden="true" /> {preset.label}
                </button>
              ))}
              <button
                type="button"
                className="button quiet"
                onClick={() => generateAudioSample(880, "chime-880hz")}
              >
                <Mic size={14} aria-hidden="true" /> Chime WAV
              </button>
              <button
                type="button"
                className="button primary"
                disabled={busy}
                onClick={runOmni}
              >
                <Play size={14} aria-hidden="true" />{" "}
                {busy ? "Running herb-omni…" : "Run with herb-omni"}
              </button>
            </div>
          </div>

          <div className="omni-upload-row">
            <input
              ref={imgInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0] ?? null;
                if (f) setPreviewImage(f);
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
          </div>

          {imageUrl ? (
            <div className="omni-canvas-stage">
              <img src={imageUrl} alt="Uploaded multimodal input" />
              {boxEntries.length > 0 && (
                <svg
                  className="omni-box-overlay"
                  viewBox="0 0 100 100"
                  preserveAspectRatio="none"
                  aria-label="Bounding box predictions"
                >
                  {boxEntries.map(([qid, ans], idx) => {
                    const color = BOX_COLORS[idx % BOX_COLORS.length];
                    const x = Math.max(0, Math.min(100, ans.box.left * 100));
                    const y = Math.max(0, Math.min(100, ans.box.top * 100));
                    const w = Math.max(
                      1,
                      Math.min(100 - x, (ans.box.right - ans.box.left) * 100),
                    );
                    const h = Math.max(
                      1,
                      Math.min(100 - y, (ans.box.bottom - ans.box.top) * 100),
                    );
                    return (
                      <g key={qid}>
                        <rect
                          x={x}
                          y={y}
                          width={w}
                          height={h}
                          fill={`${color}22`}
                          stroke={color}
                          strokeWidth="1.2"
                        />
                        <text
                          x={x + 1}
                          y={Math.max(4, y - 1.5)}
                          fill={color}
                          fontSize="3.6"
                          fontWeight="700"
                        >
                          {qid} ({Math.round(ans.confidence * 100)}%)
                        </text>
                      </g>
                    );
                  })}
                </svg>
              )}
            </div>
          ) : (
            <div className="omni-empty-stage">
              <ImageIcon size={28} aria-hidden="true" />
              <p>Upload an image or click a sample scene above to preview bounding boxes.</p>
            </div>
          )}

          {audioUrl && (
            <div className="omni-audio-bar">
              <span>Audio clip: {audioFile?.name}</span>
              <audio controls src={audioUrl} />
            </div>
          )}

          <label className="omni-field">
            <span>Context text</span>
            <textarea
              rows={2}
              value={stateText}
              onChange={(e) => setStateText(e.target.value)}
            />
          </label>

          <label className="omni-field">
            <span>Typed questions JSON (noul, choice, score, box)</span>
            <textarea
              rows={10}
              className="mono"
              value={questionsJson}
              onChange={(e) => setQuestionsJson(e.target.value)}
            />
          </label>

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
            <strong>2. Typed Judgments &amp; Telemetry</strong>
            {result && (
              <span className="herb-telemetry-pill">
                {[
                  result.model,
                  latencyMs != null ? `${latencyMs}ms e2e` : null,
                  result._playgroundUsage?.upstreamMs != null
                    ? `${result._playgroundUsage.upstreamMs}ms upstream`
                    : null,
                  result._playgroundUsage?.cache,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            )}
          </div>

          {result?._serverTiming && (
            <p className="omni-timing">
              <code>Server-Timing: {result._serverTiming}</code>
            </p>
          )}

          {!result ? (
            <p className="muted">
              Click a sample scene (or upload media) and press <strong>Run with herb-omni</strong>{" "}
              to inspect probabilities and SVG bounding boxes.
            </p>
          ) : (
            <div className="omni-answer-list">
              {Object.entries(result.answers).map(([qid, ans], idx) => (
                <article key={qid} className="omni-answer-card">
                  <div className="omni-answer-head">
                    <strong>{qid}</strong>
                    <span className="badge">{ans.type.toUpperCase()}</span>
                  </div>
                  {ans.type === "noul" && (
                    <p>
                      Probability yes: <strong>{percent(ans.noul)}</strong>
                    </p>
                  )}
                  {ans.type === "choice" && (
                    <>
                      <p>
                        Choice: <strong>{ans.choice}</strong> ({percent(ans.confidence)} conf)
                      </p>
                      <div className="omni-dist">
                        {Object.entries(ans.probabilities)
                          .sort((a, b) => b[1] - a[1])
                          .map(([k, p]) => (
                            <span key={k}>
                              {k}: {percent(p)}
                            </span>
                          ))}
                      </div>
                    </>
                  )}
                  {ans.type === "score" && (
                    <p>
                      Score: <strong>{ans.score.toFixed(2)}</strong> ({percent(ans.confidence)}{" "}
                      conf)
                    </p>
                  )}
                  {ans.type === "box" && (
                    <p style={{ color: BOX_COLORS[idx % BOX_COLORS.length] }}>
                      Box [{ans.box.left.toFixed(2)}, {ans.box.top.toFixed(2)} →{" "}
                      {ans.box.right.toFixed(2)}, {ans.box.bottom.toFixed(2)}] ·{" "}
                      {percent(ans.confidence)} conf
                    </p>
                  )}
                </article>
              ))}
            </div>
          )}

          <details className="omni-inspector">
            <summary>Inspect request &amp; response JSON</summary>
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
