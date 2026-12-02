import { test } from "node:test";
import assert from "node:assert/strict";
import { GET } from "../app/api/models/route";

test("GET /api/models proxies live /v1/models and normalizes id+name fields", async () => {
  const original = globalThis.fetch;
  const prevUrl = process.env.TYPESAFE_API_URL;
  process.env.TYPESAFE_API_URL = "https://herb.ericlewis.ai/v1/systemone";

  let seenUrl = "";
  globalThis.fetch = async (url) => {
    seenUrl = String(url);
    return new Response(
      JSON.stringify({
        models: [
          {
            name: "herb-150m",
            description: "herb-150m typed decision model (noul, choice, score, span).",
            release_date: "2026-12-01",
          },
          {
            name: "herb-380m",
            description: "Future 380M super-model.",
            release_date: "2026-12-02",
          },
        ],
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  };

  try {
    const res = await GET(new Request("https://herb.ericlewis.ai/api/models"));
    assert.equal(res.status, 200);
    assert.equal(seenUrl, "https://herb.ericlewis.ai/v1/models");
    const json = await res.json();
    assert.equal(json.source, "live");
    assert.equal(json.models.length, 2);
    assert.equal(json.models[0].id, "herb-150m");
    assert.equal(json.models[0].name, "herb-150m");
    assert.equal(json.models[1].id, "herb-380m");
  } finally {
    globalThis.fetch = original;
    if (prevUrl === undefined) delete process.env.TYPESAFE_API_URL;
    else process.env.TYPESAFE_API_URL = prevUrl;
  }
});

test("GET /api/models returns graceful fallback when upstream is unreachable", async () => {
  const original = globalThis.fetch;
  const prevUrl = process.env.TYPESAFE_API_URL;
  process.env.TYPESAFE_API_URL = "https://herb.ericlewis.ai/v1/systemone";

  globalThis.fetch = async () => {
    throw new Error("network down");
  };

  try {
    const res = await GET(new Request("https://herb.ericlewis.ai/api/models"));
    assert.equal(res.status, 200);
    const json = await res.json();
    assert.equal(json.source, "fallback");
    assert.ok(Array.isArray(json.models) && json.models.length >= 5);
    assert.ok(json.models.some((m: { id: string }) => m.id === "herb-latest"));
    assert.ok(json.models.some((m: { id: string }) => m.id === "herb-380m"));
    assert.ok(json.models.some((m: { id: string }) => m.id === "herb-omni-v3"));
  } finally {
    globalThis.fetch = original;
    if (prevUrl === undefined) delete process.env.TYPESAFE_API_URL;
    else process.env.TYPESAFE_API_URL = prevUrl;
  }
});
