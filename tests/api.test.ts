import { test } from "node:test";
import assert from "node:assert/strict";
import { validatePayload, readBoundedBody } from "../lib/api";
import { buildMemeRequest, memeSamples } from "../lib/memes";
import { POST } from "../app/api/run/route";
import { GET as healthGET } from "../app/api/health/route";
const payload = {
  state: "hello",
  questions: { reply: { type: "noul", instructions: "Should we reply?" } },
};
test("API validates supported types and rejects invalid closed sets", () => {
  assert.equal(validatePayload(payload).model, "herb-latest");
  for (const value of [
    {},
    {
      ...payload,
      questions: {
        x: { type: "choice", instructions: "choose", criteria: { a: "only" } },
      },
    },
    {
      ...payload,
      questions: {
        x: { type: "score", instructions: "score", criteria: ["only"] },
      },
    },
  ])
    assert.throws(() => validatePayload(value));
});
test("bounded body stops oversized streams", async () => {
  await assert.rejects(readBoundedBody(new Blob(["abcdef"]).stream(), 3));
  assert.equal(await readBoundedBody(new Blob(["abc"]).stream(), 3), "abc");
});
test("API rejects cross origin before provider access", async () => {
  const r = await POST(
    new Request("https://demo.test/api/run", {
      method: "POST",
      headers: {
        origin: "https://evil.test",
        "content-type": "application/json",
      },
      body: JSON.stringify(payload),
    }),
  );
  assert.equal(r.status, 403);
});
test("API strips unknown properties and handles prototype names safely", () => {
  const p = validatePayload(
    JSON.parse(
      '{"state":"test","questions":{"__proto__":{"type":"noul","instructions":"test","secret":"no"}}}',
    ),
  );
  assert.equal(Object.keys(p.questions)[0], "__proto__");
  assert.equal(Object.hasOwn(p.questions.__proto__, "secret"), false);
});
test("all meme examples use validated closed sets, never free text", () => {
  for (const sample of memeSamples) {
    const p = validatePayload(buildMemeRequest(sample));
    assert.equal(Object.keys(p.questions).length, 4);
    assert.ok(
      Object.values(p.questions).every(
        (q) => q.type === "choice" || q.type === "noul",
      ),
    );
  }
  assert.throws(() =>
    buildMemeRequest({
      setup: "",
      punchline: "",
      context: "",
      audience: "everyone",
    }),
  );
});
test("same-origin dev host reaches provider; key stays in the authorization header", async () => {
  const original = globalThis.fetch;
  const key = process.env.TYPESAFE_API_KEY;
  process.env.TYPESAFE_API_KEY = "test-server-only-secret";
  globalThis.fetch = async (url, init) => {
    assert.equal(url, "https://api.typesafe.ai/v1/systemone");
    assert.equal(
      (init?.headers as Record<string, string>).Authorization,
      "Bearer test-server-only-secret",
    );
    assert.ok(!String(init?.body).includes("test-server-only-secret"));
    return Response.json({ answers: { reply: { type: "noul", noul: 0.9 } } });
  };
  try {
    const r = await POST(
      new Request("http://localhost:3001/api/run", {
        method: "POST",
        headers: {
          host: "127.0.0.1:3001",
          origin: "http://127.0.0.1:3001",
          "content-type": "application/json",
        },
        body: JSON.stringify(payload),
      }),
    );
    assert.equal(r.status, 200);
    assert.ok(!(await r.text()).includes("test-server-only-secret"));
  } finally {
    globalThis.fetch = original;
    if (key === undefined) delete process.env.TYPESAFE_API_KEY;
    else process.env.TYPESAFE_API_KEY = key;
  }
});
test("blank keys are unconfigured and invalid upstream shapes are rejected", async () => {
  const original = globalThis.fetch;
  const key = process.env.TYPESAFE_API_KEY;
  const makeRequest = () =>
    new Request("https://demo.test/api/run", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
  try {
    process.env.TYPESAFE_API_KEY = "   ";
    assert.equal((await POST(makeRequest())).status, 503);
    process.env.TYPESAFE_API_KEY = " test-only ";
    for (const value of [null, [], 42, {}, { answers: [] }]) {
      globalThis.fetch = async () => Response.json(value);
      assert.equal((await POST(makeRequest())).status, 502);
    }
  } finally {
    globalThis.fetch = original;
    if (key === undefined) delete process.env.TYPESAFE_API_KEY;
    else process.env.TYPESAFE_API_KEY = key;
  }
});

test("personal key overrides server default without entering model payload or response", async () => {
  const original = globalThis.fetch;
  const previous = process.env.TYPESAFE_API_KEY;
  process.env.TYPESAFE_API_KEY = "default-test-key";
  let calls = 0;
  globalThis.fetch = async (_, init) => {
    calls++;
    assert.equal(
      (init?.headers as Record<string, string>).Authorization,
      "Bearer personal-test-key",
    );
    assert.ok(!String(init?.body).includes("personal-test-key"));
    return Response.json({ answers: { reply: { type: "noul", noul: 0.9 } } });
  };
  try {
    const response = await POST(
      new Request("https://demo.test/api/run", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-typesafe-api-key": "personal-test-key",
        },
        body: JSON.stringify(payload),
      }),
    );
    assert.equal(response.status, 200);
    assert.ok(!(await response.text()).includes("personal-test-key"));
    const invalid = await POST(
      new Request("https://demo.test/api/run", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-typesafe-api-key": "bad key",
        },
        body: JSON.stringify(payload),
      }),
    );
    assert.equal(invalid.status, 400);
    assert.equal(calls, 1);
  } finally {
    globalThis.fetch = original;
    if (previous === undefined) delete process.env.TYPESAFE_API_KEY;
    else process.env.TYPESAFE_API_KEY = previous;
  }
});

test("custom TYPESAFE_API_URL allows keyless requests and maps jev-* models when TYPESAFE_MODEL is set", async () => {
  const original = globalThis.fetch;
  const prevKey = process.env.TYPESAFE_API_KEY;
  const prevUrl = process.env.TYPESAFE_API_URL;
  const prevModel = process.env.TYPESAFE_MODEL;
  process.env.TYPESAFE_API_KEY = "";
  process.env.TYPESAFE_API_URL = "https://herb.ericlewis.ai/v1/systemone";
  process.env.TYPESAFE_MODEL = "herb-latest";

  const seen: Array<{ url: string; auth: string | undefined; model: string }> =
    [];
  globalThis.fetch = async (url, init) => {
    const headers = init?.headers as Record<string, string>;
    const body = JSON.parse(String(init?.body));
    seen.push({
      url: String(url),
      auth: headers.Authorization,
      model: body.model,
    });
    return Response.json({
      model: "herb-150m",
      answers: { reply: { type: "noul", noul: 0.9 } },
      usage: { input_tokens: 12, output_tokens: 0 },
    });
  };

  try {
    const healthRes = await healthGET();
    assert.deepEqual(await healthRes.json(), { ok: true, configured: true });

    const r1 = await POST(
      new Request("https://demo.test/api/run", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      }),
    );
    assert.equal(r1.status, 200);

    const r2 = await POST(
      new Request("https://demo.test/api/run", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...payload, model: "herb-150m" }),
      }),
    );
    assert.equal(r2.status, 200);

    assert.deepEqual(seen, [
      {
        url: "https://herb.ericlewis.ai/v1/systemone",
        auth: undefined,
        model: "herb-latest",
      },
      {
        url: "https://herb.ericlewis.ai/v1/systemone",
        auth: undefined,
        model: "herb-150m",
      },
    ]);

    process.env.TYPESAFE_API_URL = "ftp://invalid.example";
    const invalidUrl = await POST(
      new Request("https://demo.test/api/run", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      }),
    );
    assert.equal(invalidUrl.status, 503);
    assert.equal(seen.length, 2);
  } finally {
    globalThis.fetch = original;
    if (prevKey === undefined) delete process.env.TYPESAFE_API_KEY;
    else process.env.TYPESAFE_API_KEY = prevKey;
    if (prevUrl === undefined) delete process.env.TYPESAFE_API_URL;
    else process.env.TYPESAFE_API_URL = prevUrl;
    if (prevModel === undefined) delete process.env.TYPESAFE_MODEL;
    else process.env.TYPESAFE_MODEL = prevModel;
  }
});

test("TYPESAFE_DISABLE_RATE_LIMIT=1 lifts concurrent limits and reports unthrottled health", async () => {
  const original = globalThis.fetch;
  const prevUrl = process.env.TYPESAFE_API_URL;
  const prevDisable = process.env.TYPESAFE_DISABLE_RATE_LIMIT;
  process.env.TYPESAFE_API_URL = "https://herb.ericlewis.ai/v1/systemone";
  process.env.TYPESAFE_DISABLE_RATE_LIMIT = "1";

  let release!: () => void;
  const gate = new Promise<void>((r) => {
    release = r;
  });
  let inFlight = 0;
  let maxInFlight = 0;
  globalThis.fetch = async () => {
    inFlight++;
    maxInFlight = Math.max(maxInFlight, inFlight);
    await gate;
    inFlight--;
    return Response.json({
      model: "herb-150m",
      answers: { reply: { type: "noul", noul: 0.9 } },
    });
  };

  try {
    const healthRes = await healthGET();
    assert.deepEqual(await healthRes.json(), {
      ok: true,
      configured: true,
      unthrottled: true,
    });

    const requests = Array.from({ length: 4 }, () =>
      POST(
        new Request("https://demo.test/api/run", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(payload),
        }),
      ),
    );
    await new Promise((r) => setTimeout(r, 15));
    assert.equal(maxInFlight, 4);
    release();
    const responses = await Promise.all(requests);
    assert.ok(responses.every((r) => r.status === 200));
  } finally {
    release?.();
    globalThis.fetch = original;
    if (prevUrl === undefined) delete process.env.TYPESAFE_API_URL;
    else process.env.TYPESAFE_API_URL = prevUrl;
    if (prevDisable === undefined) delete process.env.TYPESAFE_DISABLE_RATE_LIMIT;
    else process.env.TYPESAFE_DISABLE_RATE_LIMIT = prevDisable;
  }
});

test("X-Herb-Model selects herb-omni and forwards X-Herb-* telemetry headers", async () => {
  const original = globalThis.fetch;
  const prevUrl = process.env.TYPESAFE_API_URL;
  const prevModel = process.env.TYPESAFE_MODEL;
  process.env.TYPESAFE_API_URL = "https://herb.ericlewis.ai/v1/systemone";
  process.env.TYPESAFE_MODEL = "herb-latest";

  let seenModel: string | undefined;
  let seenHeader: string | undefined;
  globalThis.fetch = async (_url, init) => {
    const body = JSON.parse(String(init?.body));
    seenModel = body.model;
    seenHeader = (init?.headers as Record<string, string>)["X-Herb-Model"];
    return new Response(
      JSON.stringify({
        model: "herb-omni-340m",
        answers: { reply: { type: "noul", noul: 0.88 } },
        usage: { input_tokens: 18, output_tokens: 0 },
      }),
      {
        status: 200,
        headers: {
          "Content-Type": "application/json",
          "X-Herb-Upstream": "herb-omni",
          "X-Herb-Upstream-Ms": "27",
          "X-Herb-Cache": "MISS",
          "X-Herb-Truncated": "true",
          "X-Herb-Max-Seq-Len": "32768",
          "X-Herb-Dropped-State-Tokens": "42",
        },
      },
    );
  };

  try {
    const res = await POST(
      new Request("https://demo.test/api/run", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-herb-model": "herb-omni",
        },
        body: JSON.stringify(payload),
      }),
    );
    assert.equal(res.status, 200);
    assert.equal(seenModel, "herb-omni");
    assert.equal(seenHeader, "herb-omni");
    assert.equal(res.headers.get("X-Herb-Upstream"), "herb-omni");
    assert.equal(res.headers.get("X-Herb-Upstream-Ms"), "27");
    assert.equal(res.headers.get("X-Herb-Cache"), "MISS");
    assert.equal(res.headers.get("X-Herb-Truncated"), "true");
    assert.equal(res.headers.get("X-Herb-Max-Seq-Len"), "32768");
    assert.equal(res.headers.get("X-Herb-Dropped-State-Tokens"), "42");
    const json = await res.json();
    assert.equal(json._playgroundUsage.upstream, "herb-omni");
    assert.equal(json._playgroundUsage.upstreamMs, 27);
    assert.equal(json._playgroundUsage.cache, "MISS");
    assert.equal(json._playgroundUsage.truncated, true);
    assert.equal(json._playgroundUsage.maxSeqLen, 32768);
    assert.equal(json._playgroundUsage.droppedStateTokens, 42);
  } finally {
    globalThis.fetch = original;
    if (prevUrl === undefined) delete process.env.TYPESAFE_API_URL;
    else process.env.TYPESAFE_API_URL = prevUrl;
    if (prevModel === undefined) delete process.env.TYPESAFE_MODEL;
    else process.env.TYPESAFE_MODEL = prevModel;
  }
});
