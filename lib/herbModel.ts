export const HERB_MODELS = [
  { id: "herb-latest", label: "herb-latest (150M)" },
  { id: "herb-150m", label: "herb-150m" },
  { id: "herb-omni", label: "herb-omni (340M)" },
] as const;

export type HerbModelId = (typeof HERB_MODELS)[number]["id"];

const MODEL_STORAGE_KEY = "herb-playground-model";
export const HERB_MODEL_EVENT = "herb-model-change";
const VALID_MODEL_IDS = new Set<string>(HERB_MODELS.map((m) => m.id));

export type HerbTelemetry = {
  model: string | null;
  upstream: string | null;
  upstreamMs: number | null;
  cache: string | null;
};

let lastTelemetry: HerbTelemetry | null = null;
const modelListeners = new Set<() => void>();
const telemetryListeners = new Set<() => void>();

export function readHerbModel(): HerbModelId {
  if (typeof window === "undefined") return "herb-latest";
  try {
    const saved = localStorage.getItem(MODEL_STORAGE_KEY)?.trim() ?? "";
    if (VALID_MODEL_IDS.has(saved)) return saved as HerbModelId;
  } catch {
    /* ignore storage errors */
  }
  return "herb-latest";
}

export function saveHerbModel(value: string) {
  const clean = value.trim();
  if (!VALID_MODEL_IDS.has(clean)) return;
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
