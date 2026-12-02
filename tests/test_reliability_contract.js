const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.resolve(__dirname, "..");

test("reliabilityData presets use strict criteria contract (never legacy choices key)", () => {
  const src = fs.readFileSync(
    path.join(ROOT, "components", "reliability", "reliabilityData.ts"),
    "utf8",
  );
  assert.equal(/\bchoices\s*:/.test(src), false, "Found invalid 'choices:' key in reliabilityData.ts");
  assert.ok(src.includes("criteria: {"), "Expected strict 'criteria:' key in LIVE_PROBE_PRESETS");

  const binMatches = [...src.matchAll(/rangeLabel:\s*"([^"]+)",\s*midpoint:\s*[0-9.]+,\s*count:\s*(\d+)/g)];
  assert.equal(binMatches.length, 14, "Expected 6 bins for 380m + 8 bins for 150m");
  const sum380 = binMatches.slice(0, 6).reduce((acc, m) => acc + Number(m[2]), 0);
  const sum150 = binMatches.slice(6, 14).reduce((acc, m) => acc + Number(m[2]), 0);
  assert.equal(sum380, 2250, "Herb-380M calibration bins must sum to 2,250 rows");
  assert.equal(sum150, 2250, "Herb-150M calibration bins must sum to 2,250 rows");
});

test("playground OpenAPI mirror and routes expose herb-380m, herb-omni-v3, and truncation headers", () => {
  const openapi = JSON.parse(fs.readFileSync(path.join(ROOT, "public", "openapi.json"), "utf8"));
  const models = openapi.paths["/v1/models"].get.responses["200"].content["application/json"].examples.default.value.models;
  const names = new Set(models.map((m) => m.name));
  for (const required of ["herb-150m", "herb-380m", "herb-omni", "herb-omni-v3"]) {
    assert.ok(names.has(required), `OpenAPI mirror missing model ${required}`);
  }
  const sysHeaders = openapi.paths["/v1/systemone"].post.responses["200"].headers;
  for (const hdr of ["X-Herb-Truncated", "X-Herb-Max-Seq-Len", "X-Herb-Dropped-State-Tokens"]) {
    assert.ok(sysHeaders[hdr], `OpenAPI /v1/systemone missing header ${hdr}`);
  }
});

test("/reliability is linked cleanly across shell, home, omni studio, and docs", () => {
  for (const relPath of [
    "components/shell.tsx",
    "components/PlaygroundHome.tsx",
    "components/OmniStudioLab.tsx",
    "components/docs/DocsShell.tsx",
  ]) {
    const text = fs.readFileSync(path.join(ROOT, relPath), "utf8");
    assert.ok(text.includes("/reliability"), `${relPath} should link to /reliability`);
  }
});
