export type HerbModelOption = {
  id: string;
  label: string;
};

export const HERB_MODELS: HerbModelOption[] = [
  { id: "herb-latest", label: "herb-latest (150M)" },
  { id: "herb-150m", label: "herb-150m" },
  { id: "herb-380m", label: "herb-380m (380M)" },
  { id: "herb-omni", label: "herb-omni (340M)" },
  { id: "herb-omni-v3", label: "herb-omni-v3 (Omni v3)" },
];

export type HerbModelId = string;

const MODEL_STORAGE_KEY = "herb-playground-model";
export const HERB_MODEL_EVENT = "herb-model-change";
const HERB_MODELS_EVENT = "herb-models-hydrate";
const MODEL_ID_RE = /^[a-zA-Z0-9._:/-]{1,128}$/;

export type HerbTelemetry = {
  model: string | null;
  upstream: string | null;
  upstreamMs: number | null;
  cache: string | null;
  truncated?: boolean | null;
  maxSeqLen?: number | null;
  droppedStateTokens?: number | null;
};

let lastTelemetry: HerbTelemetry | null = null;
let availableModels: HerbModelOption[] = HERB_MODELS;
let modelsHydrated = false;
const modelListeners = new Set<() => void>();
const availableModelsListeners = new Set<() => void>();
const telemetryListeners = new Set<() => void>();

const DROPDOWN_ALIAS_SKIP = new Set([
  "jev",
  "jev-latest",
  "herb-omni-latest",
  "herb-omni-v3-latest",
  "herb-380m-latest",
  "herb-vl-latest",
]);

function isDropdownModelId(id: string): boolean {
  const norm = id.trim().toLowerCase();
  if (!norm || norm.includes("/")) return false;
  if (DROPDOWN_ALIAS_SKIP.has(norm)) return false;
  return true;
}

function formatModelLabel(id: string): string {
  const known = HERB_MODELS.find((m) => m.id === id);
  if (known) return known.label;
  if (id === "herb-omni-340m") return "herb-omni-340m (Omni)";
  if (id === "herb-omni-v3") return "herb-omni-v3 (Omni v3)";
  if (id === "herb-380m") return "herb-380m (380M)";
  if (id === "herb-240m-vl") return "herb-240m-vl (Vision)";
  return id;
}

export function readAvailableModels(): HerbModelOption[] {
  return availableModels;
}

export function subscribeAvailableModels(listener: () => void): () => void {
  availableModelsListeners.add(listener);
  if (typeof window === "undefined")
    return () => availableModelsListeners.delete(listener);
  const onEvent = () => listener();
  window.addEventListener(HERB_MODELS_EVENT, onEvent);
  return () => {
    availableModelsListeners.delete(listener);
    window.removeEventListener(HERB_MODELS_EVENT, onEvent);
  };
}

export async function hydrateHerbModels(): Promise<void> {
  if (typeof window === "undefined" || modelsHydrated) return;
  modelsHydrated = true;
  try {
    const res = await fetch("/api/models", { cache: "no-store" });
    if (!res.ok) return;
    const data = (await res.json()) as {
      models?: Array<{ id?: unknown; label?: unknown; name?: unknown }>;
      data?: Array<{ id?: unknown }>;
    };
    const rawList = Array.isArray(data?.models)
      ? data.models
      : Array.isArray(data?.data)
        ? data.data
        : [];
    const seen = new Set<string>();
    const next: HerbModelOption[] = [];
    for (const item of rawList) {
      const id = typeof item?.id === "string" ? item.id.trim() : "";
      if (!id || !MODEL_ID_RE.test(id) || seen.has(id) || !isDropdownModelId(id)) continue;
      seen.add(id);
      next.push({ id, label: formatModelLabel(id) });
    }
    if (!next.length) return;
    availableModels = next;
    window.dispatchEvent(new Event(HERB_MODELS_EVENT));
    availableModelsListeners.forEach((fn) => fn());
  } catch {
    /* keep SSR fallback models when /api/models is unavailable */
  }
}

export function readHerbModel(): HerbModelId {
  if (typeof window === "undefined") return "herb-latest";
  try {
    const saved = localStorage.getItem(MODEL_STORAGE_KEY)?.trim() ?? "";
    if (MODEL_ID_RE.test(saved)) return saved;
  } catch {
    /* ignore storage errors */
  }
  return "herb-latest";
}

export function saveHerbModel(value: string) {
  const clean = value.trim();
  if (!MODEL_ID_RE.test(clean)) return;
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(MODEL_STORAGE_KEY, clean);
    } catch {
      /* ignore storage errors */
    }
    window.dispatchEvent(new Event(HERB_MODEL_EVENT));
  }
  modelListeners.forEach((fn) => fn());
}

export function subscribeHerbModel(listener: () => void): () => void {
  modelListeners.add(listener);
  if (typeof window === "undefined") return () => modelListeners.delete(listener);
  const onEvent = () => listener();
  window.addEventListener(HERB_MODEL_EVENT, onEvent);
  window.addEventListener("storage", onEvent);
  return () => {
    modelListeners.delete(listener);
    window.removeEventListener(HERB_MODEL_EVENT, onEvent);
    window.removeEventListener("storage", onEvent);
  };
}

export function recordLastTelemetry(telemetry: HerbTelemetry) {
  if (!telemetry.upstream && telemetry.upstreamMs == null && !telemetry.cache)
    return;
  lastTelemetry = telemetry;
  telemetryListeners.forEach((fn) => fn());
}

export function readLastTelemetry(): HerbTelemetry | null {
  return lastTelemetry;
}

export function subscribeLastTelemetry(listener: () => void): () => void {
  telemetryListeners.add(listener);
  return () => {
    telemetryListeners.delete(listener);
  };
}
