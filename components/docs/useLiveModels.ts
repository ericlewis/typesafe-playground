"use client";

import { useEffect, useState } from "react";

export type LiveModelInfo = {
  name: string;
  description?: string;
  release_date?: string;
};

export const DEFAULT_LIVE_MODELS: LiveModelInfo[] = [
  {
    name: "herb-150m",
    description: "herb-150m typed decision model (noul, choice, score, span).",
    release_date: "2026-12-01",
  },
  {
    name: "herb-latest",
    description: "Alias for herb-150m.",
    release_date: "2026-12-01",
  },
  {
    name: "herb-380m",
    description: "herb-380m flagship text decision model (47.92 o1 / 48.64 o4 DI 0.3, 4.34ms L4).",
    release_date: "2026-12-02",
  },
  {
    name: "herb-omni-v3",
    description: "herb-omni-v3 early-fusion multimodal decision model (vision, audio, cross-ref box).",
    release_date: "2026-12-02",
  },
  {
    name: "herb-omni-340m",
    description: "herb-omni-340m multimodal decision model (text, vision, audio; noul, choice, score, box).",
    release_date: "2026-12-01",
  },
  {
    name: "herb-omni",
    description: "Alias for herb-omni-340m.",
    release_date: "2026-12-01",
  },
  {
    name: "herb-omni-latest",
    description: "Alias for herb-omni-340m.",
    release_date: "2026-12-01",
  },
];

function normalizeModels(raw: unknown): LiveModelInfo[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: LiveModelInfo[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    const name =
      typeof rec.name === "string"
        ? rec.name.trim()
        : typeof rec.id === "string"
          ? rec.id.trim()
          : "";
    if (!name || seen.has(name)) continue;
    seen.add(name);
    out.push({
      name,
      description: typeof rec.description === "string" ? rec.description : undefined,
      release_date: typeof rec.release_date === "string" ? rec.release_date : undefined,
    });
  }
  return out;
}

export function useLiveModels() {
  const [models, setModels] = useState<LiveModelInfo[]>(DEFAULT_LIVE_MODELS);
  const [isLive, setIsLive] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/models", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data) return;
        const parsed = normalizeModels(data.models);
        if (parsed.length > 0) {
          setModels(parsed);
          setIsLive(true);
        }
      })
      .catch(() => {
        // Keep fallback models silently if /api/models is unavailable.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return { models, isLive };
}
