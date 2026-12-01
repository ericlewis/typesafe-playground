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
