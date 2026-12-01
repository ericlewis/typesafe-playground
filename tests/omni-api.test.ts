import { test } from "node:test";
import assert from "node:assert/strict";
import { POST } from "../app/api/omni/route";

test("POST /api/omni forwards multipart image+audio with Danger-Zone & X-Herb-Model headers", async () => {
  const original = globalThis.fetch;
  const prevUrl = process.env.TYPESAFE_API_URL;
  process.env.TYPESAFE_API_URL = "https://herb.ericlewis.ai/v1/systemone";

  let seenUrl = "";
  let seenHeaders: Record<string, string> = {};
  globalThis.fetch = async (url, init) => {
    seenUrl = String(url);
    seenHeaders = (init?.headers as Record<string, string>) ?? {};
    return new Response(
      JSON.stringify({
        model: "herb-omni-340m",
        answers: {
          region: {
            type: "box",
            box: { top: 0.1, left: 0.2, bottom: 0.8, right: 0.9 },
            confidence: 0.88,
          },
        },
        usage: { input_tokens: 410, output_tokens: 0 },
      }),
      {
        status: 200,
        headers: {
          "Content-Type": "application/json",
          "X-Herb-Upstream": "herb-omni",
          "X-Herb-Upstream-Ms": "42",
          "X-Herb-Cache": "PASS",
          "Server-Timing": "infer;dur=12.4, total;dur=15.0",
        },
      },
    );
  };

  try {
    const form = new FormData();
    form.append(
      "request",
      JSON.stringify({
        model: "herb-omni",
        state: { image: { $asset: "img" }, audio: { $asset: "clip" } },
        assets: {
          img: { type: "image", format: "png", part: "img" },
          clip: { type: "audio", format: "wav", part: "clip" },
        },
        questions: {
          region: { type: "box", instructions: "Locate the red stop sign." },
        },
      }),
    );
    form.append("img", new Blob([new Uint8Array([137, 80, 78, 71])], { type: "image/png" }), "test.png");
    form.append("clip", new Blob([new Uint8Array([82, 73, 70, 70])], { type: "audio/wav" }), "test.wav");

    const res = await POST(
      new Request("https://herb.ericlewis.ai/api/omni", {
        method: "POST",
        body: form,
      }),
    );
    assert.equal(res.status, 200);
    assert.equal(seenUrl, "https://herb.ericlewis.ai/v1/systemone");
    assert.equal(seenHeaders["X-Herb-Model"], "herb-omni");
    assert.equal(seenHeaders["TypeSafe-Danger-Zone-Images"], "true");
    assert.equal(seenHeaders["TypeSafe-Danger-Zone-Audio"], "true");
    assert.equal(res.headers.get("X-Herb-Upstream"), "herb-omni");
    assert.equal(res.headers.get("Server-Timing"), "infer;dur=12.4, total;dur=15.0");
    const json = await res.json();
    assert.equal(json.answers.region.type, "box");
    assert.equal(json._playgroundUsage.upstream, "herb-omni");
  } finally {
    globalThis.fetch = original;
    if (prevUrl === undefined) delete process.env.TYPESAFE_API_URL;
    else process.env.TYPESAFE_API_URL = prevUrl;
  }
});

test("POST /api/omni rejects cross-origin and non-multipart requests", async () => {
  const cross = await POST(
    new Request("https://herb.ericlewis.ai/api/omni", {
      method: "POST",
      headers: { origin: "https://evil.test", "content-type": "multipart/form-data" },
    }),
  );
  assert.equal(cross.status, 403);

  const jsonReq = await POST(
    new Request("https://herb.ericlewis.ai/api/omni", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{}",
    }),
  );
  assert.equal(jsonReq.status, 415);
});

test("POST /api/omni forwards multi-image scene + exemplars (<ghs02>, <water_mol>) for SpatialBoxHead v2.5", async () => {
  const original = globalThis.fetch;
  const prevUrl = process.env.TYPESAFE_API_URL;
  process.env.TYPESAFE_API_URL = "https://herb.ericlewis.ai/v1/systemone";

  let seenHeaders: Record<string, string> = {};
  let seenPartKeys: string[] = [];
  let seenRequestPayload: Record<string, unknown> | null = null;
  globalThis.fetch = async (_url, init) => {
    seenHeaders = (init?.headers as Record<string, string>) ?? {};
    const outForm = init?.body as FormData;
    seenPartKeys = Array.from(outForm.keys());
    const reqStr = outForm.get("request");
    seenRequestPayload = typeof reqStr === "string" ? JSON.parse(reqStr) : null;
    return new Response(
      JSON.stringify({
        model: "herb-omni-340m",
        answers: {
          locate_ghs02: {
            type: "box",
            box: { top: 0.14, left: 0.18, bottom: 0.42, right: 0.36 },
            confidence: 0.94,
          },
          locate_water: {
            type: "box",
            box: { top: 0.51, left: 0.62, bottom: 0.82, right: 0.84 },
            confidence: 0.89,
          },
        },
        usage: { input_tokens: 680, output_tokens: 0 },
      }),
      {
        status: 200,
        headers: {
          "Content-Type": "application/json",
          "X-Herb-Upstream": "herb-omni",
          "X-Herb-Upstream-Ms": "18",
          "Server-Timing": "infer;dur=7.2, total;dur=9.1",
        },
      },
    );
  };

  try {
    const form = new FormData();
    form.append(
      "request",
      JSON.stringify({
        model: "herb-omni",
        box_zoom: true,
        assets: {
          scene: { type: "image", format: "png", part: "scene" },
          ghs02: { type: "image", format: "png", part: "ghs02" },
          water_mol: { type: "image", format: "png", part: "water_mol" },
        },
        state: {
          text: "Laboratory supply shelf with labeled liquid bottles.",
          image: { $asset: "scene" },
        },
        questions: {
          locate_ghs02: { type: "box", instructions: "Locate <ghs02> inside <scene>." },
          locate_water: { type: "box", instructions: "Where is <water_mol>?" },
        },
      }),
    );
    const png = new Uint8Array([137, 80, 78, 71]);
    form.append("scene", new Blob([png], { type: "image/png" }), "scene.png");
    form.append("ghs02", new Blob([png], { type: "image/png" }), "ghs02.png");
    form.append("water_mol", new Blob([png], { type: "image/png" }), "water_mol.png");

    const res = await POST(
      new Request("https://herb.ericlewis.ai/api/omni", {
        method: "POST",
        body: form,
      }),
    );
    assert.equal(res.status, 200);
    assert.equal(seenHeaders["X-Herb-Model"], "herb-omni");
    assert.equal(seenHeaders["TypeSafe-Danger-Zone-Images"], "true");
    assert.equal(seenHeaders["TypeSafe-Danger-Zone-Audio"], undefined);
    assert.deepEqual(seenPartKeys.sort(), ["ghs02", "request", "scene", "water_mol"]);
    assert.equal(seenRequestPayload?.box_zoom, true);
    const json = await res.json();
    assert.equal(json.answers.locate_ghs02.confidence, 0.94);
    assert.equal(json.answers.locate_water.confidence, 0.89);

    // Missing declared multipart part must fail cleanly with HTTP 400
    const badForm = new FormData();
    badForm.append(
      "request",
      JSON.stringify({
        model: "herb-omni",
        assets: {
          scene: { type: "image", format: "png", part: "scene" },
          ghs02: { type: "image", format: "png", part: "ghs02" },
        },
        state: { image: { $asset: "scene" } },
        questions: { q: { type: "box", instructions: "Locate <ghs02>." } },
      }),
    );
    badForm.append("scene", new Blob([png], { type: "image/png" }), "scene.png");
    const missing = await POST(
      new Request("https://herb.ericlewis.ai/api/omni", {
        method: "POST",
        body: badForm,
      }),
    );
    assert.equal(missing.status, 400);
  } finally {
    globalThis.fetch = original;
    if (prevUrl === undefined) delete process.env.TYPESAFE_API_URL;
    else process.env.TYPESAFE_API_URL = prevUrl;
  }
});
