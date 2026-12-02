import { test } from "node:test";
import assert from "node:assert/strict";
import { POST } from "../app/api/span/route";
import { SPAN_PRESETS } from "../lib/span-presets";

test("POST /api/span forwards type:span request with X-Herb-Model and propagates Server-Timing", async () => {
  const original = globalThis.fetch;
  const prevUrl = process.env.TYPESAFE_API_URL;
  process.env.TYPESAFE_API_URL = "https://herb.ericlewis.ai/v1/systemone";

  let seenUrl = "";
  let seenHeaders: Record<string, string> = {};
  let seenBody: Record<string, unknown> | null = null;
  globalThis.fetch = async (url, init) => {
    seenUrl = String(url);
    seenHeaders = (init?.headers as Record<string, string>) ?? {};
    seenBody = typeof init?.body === "string" ? JSON.parse(init.body) : null;
    return new Response(
      JSON.stringify({
        model: "herb-150m",
        answers: {
          sensitive_pii: {
            type: "span",
            mode: "pii",
            target: "document",
            target_char_len: 130,
            present_prob: 0.996,
            spans: [
              {
                text: "maya.lin@acme-corp.io",
                start: 56,
                end: 77,
                utf16_start: 57,
                utf16_end: 78,
                label: "email",
                confidence: 0.997,
              },
            ],
          },
        },
        usage: { input_tokens: 48, output_tokens: 0 },
      }),
      {
        status: 200,
        headers: {
          "Content-Type": "application/json",
          "X-Herb-Upstream": "herb-150m",
          "X-Herb-Upstream-Ms": "6",
          "X-Herb-Cache": "MISS",
          "X-Herb-Truncated": "false",
          "X-Herb-Max-Seq-Len": "32768",
          "X-Herb-Dropped-State-Tokens": "0",
          "Server-Timing": "parse;dur=0.02, infer;dur=4.11, total;dur=4.42",
        },
      },
    );
  };

  try {
    const preset = SPAN_PRESETS[0];
    const res = await POST(
      new Request("https://herb.ericlewis.ai/api/span", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(preset.payload),
      }),
    );
    assert.equal(res.status, 200);
    assert.equal(seenUrl, "https://herb.ericlewis.ai/v1/systemone");
    assert.equal(seenHeaders["X-Herb-Model"], "herb-latest");
    assert.equal((seenBody as Record<string, unknown>)?.model, "herb-latest");
    assert.equal(res.headers.get("X-Herb-Upstream"), "herb-150m");
    assert.equal(res.headers.get("X-Herb-Truncated"), "false");
    assert.equal(res.headers.get("X-Herb-Max-Seq-Len"), "32768");
    assert.equal(res.headers.get("X-Herb-Dropped-State-Tokens"), "0");
    assert.equal(
      res.headers.get("Server-Timing"),
      "parse;dur=0.02, infer;dur=4.11, total;dur=4.42",
    );
    const json = await res.json();
    assert.equal(json.answers.sensitive_pii.spans[0].label, "email");
    assert.equal(json._playgroundUsage.upstream, "herb-150m");
    assert.equal(json._playgroundUsage.truncated, false);
    assert.equal(json._playgroundUsage.maxSeqLen, 32768);
    assert.equal(json._playgroundUsage.droppedStateTokens, 0);
    assert.equal(json._playgroundUsage.serverTiming, "parse;dur=0.02, infer;dur=4.11, total;dur=4.42");
  } finally {
    globalThis.fetch = original;
    if (prevUrl === undefined) delete process.env.TYPESAFE_API_URL;
    else process.env.TYPESAFE_API_URL = prevUrl;
  }
});

test("POST /api/span returns 422 when object state target is missing or non-string", async () => {
  const missingTarget = await POST(
    new Request("https://herb.ericlewis.ai/api/span", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        state: { document: "Hello world" },
        questions: {
          q1: { type: "span", mode: "pii", instructions: "Find PII" },
        },
      }),
    }),
  );
  assert.equal(missingTarget.status, 422);

  const nonStringTarget = await POST(
    new Request("https://herb.ericlewis.ai/api/span", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        state: { count: 42 },
        questions: {
          q1: { type: "span", mode: "pii", target: "count", instructions: "Find PII" },
        },
      }),
    }),
  );
  assert.equal(nonStringTarget.status, 422);
});

test("POST /api/span passes optional adapter='router' and propagates upstream 400 capability error", async () => {
  const original = globalThis.fetch;
  const prevUrl = process.env.TYPESAFE_API_URL;
  process.env.TYPESAFE_API_URL = "https://herb.ericlewis.ai/v1/systemone";

  let seenBody: Record<string, unknown> | null = null;
  globalThis.fetch = async (_url, init) => {
    seenBody = typeof init?.body === "string" ? JSON.parse(init.body) : null;
    return new Response(
      JSON.stringify({ detail: "Model 'herb-150m' does not support 'span' questions." }),
      { status: 400, headers: { "Content-Type": "application/json" } },
    );
  };

  try {
    const res = await POST(
      new Request("https://herb.ericlewis.ai/api/span", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          model: "herb-150m",
          adapter: "router",
          state: { document: "Test text" },
          questions: {
            q1: { type: "span", mode: "pii", target: "document", instructions: "Find PII" },
          },
        }),
      }),
    );
    assert.equal(res.status, 400);
    assert.equal((seenBody as Record<string, unknown>)?.adapter, "router");
    const json = await res.json();
    assert.match(json.error, /does not support 'span'/);
  } finally {
    globalThis.fetch = original;
    if (prevUrl === undefined) delete process.env.TYPESAFE_API_URL;
    else process.env.TYPESAFE_API_URL = prevUrl;
  }
});

test("POST /api/span rejects cross-origin, non-JSON, and invalid mode/threshold", async () => {
  const cross = await POST(
    new Request("https://herb.ericlewis.ai/api/span", {
      method: "POST",
      headers: { origin: "https://evil.test", "content-type": "application/json" },
      body: "{}",
    }),
  );
  assert.equal(cross.status, 403);

  const badType = await POST(
    new Request("https://herb.ericlewis.ai/api/span", {
      method: "POST",
      headers: { "content-type": "text/plain" },
      body: "hello",
    }),
  );
  assert.equal(badType.status, 415);

  const badMode = await POST(
    new Request("https://herb.ericlewis.ai/api/span", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        state: "hello",
        questions: {
          q1: { type: "span", mode: "invalid_mode", instructions: "Find" },
        },
      }),
    }),
  );
  assert.equal(badMode.status, 400);
});

test("POST /api/span forwards 4-mode parallel span request and Cache-Control: no-store", async () => {
  const original = globalThis.fetch;
  const prevUrl = process.env.TYPESAFE_API_URL;
  process.env.TYPESAFE_API_URL = "https://herb.ericlewis.ai/v1/systemone";

  let seenHeaders: Record<string, string> = {};
  let seenQuestionKeys: string[] = [];
  globalThis.fetch = async (_url, init) => {
    seenHeaders = (init?.headers as Record<string, string>) ?? {};
    const parsed = typeof init?.body === "string" ? JSON.parse(init.body) : {};
    seenQuestionKeys = Object.keys(parsed.questions ?? {});
    return new Response(
      JSON.stringify({
        model: "herb-150m",
        answers: {
          evidence: { type: "span", mode: "evidence", target: "document", target_char_len: 100, present_prob: 0.99, spans: [] },
          pii: { type: "span", mode: "pii", target: "document", target_char_len: 100, present_prob: 0.99, spans: [] },
          ner: { type: "span", mode: "ner", target: "document", target_char_len: 100, present_prob: 0.99, spans: [] },
          hallucination: { type: "span", mode: "hallucination", target: "claim", target_char_len: 50, present_prob: 0.98, spans: [] },
        },
        usage: { input_tokens: 180 },
      }),
      {
        status: 200,
        headers: {
          "Content-Type": "application/json",
          "X-Herb-Upstream": "herb-150m",
          "Server-Timing": "parse;dur=0.02, infer;dur=14.10, total;dur=14.60",
        },
      },
    );
  };

  try {
    const all4 = SPAN_PRESETS.find((p) => p.id === "all-4-modes-audit");
    assert.ok(all4);
    const res = await POST(
      new Request("https://herb.ericlewis.ai/api/span", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "cache-control": "no-store",
        },
        body: JSON.stringify(all4.payload),
      }),
    );
    assert.equal(res.status, 200);
    assert.equal(seenHeaders["Cache-Control"], "no-store");
    assert.deepEqual(seenQuestionKeys.sort(), ["evidence", "hallucination", "ner", "pii"]);
    const json = await res.json();
    assert.equal(json.usage.input_tokens, 180);
    assert.equal("output_tokens" in json.usage, false);
  } finally {
    globalThis.fetch = original;
    if (prevUrl === undefined) delete process.env.TYPESAFE_API_URL;
    else process.env.TYPESAFE_API_URL = prevUrl;
  }
});
