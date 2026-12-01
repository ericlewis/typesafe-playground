"use client";
import { useSyncExternalStore } from "react";
import type { UsageSnapshot, UsageLimit } from "../types/usage";
import { INPUT_USD_PER_MILLION } from "../lib/estimateCost";
import {
  readHerbModel,
  readLastTelemetry,
  subscribeHerbModel,
  subscribeLastTelemetry,
} from "../lib/herbModel";
export const dollars = (v: number) => `$${v.toFixed(6)}`;
function Limit({ label, value }: { label: string; value?: UsageLimit }) {
  if (!value)
    return (
      <div className="usage-limit">
        <span>{label}</span>
        <strong>Not reported</strong>
      </div>
    );
  const used = Math.max(0, value.limit - value.remaining);
  return (
    <div className="usage-limit">
      <span>
        {label} · {value.window}
      </span>
      <strong>
        {used.toLocaleString()} / {value.limit.toLocaleString()}
      </strong>
      <progress
        max={Math.max(1, value.limit)}
        value={used}
        aria-label={`${label} quota used`}
      />
      <small>{value.remaining.toLocaleString()} remaining</small>
    </div>
  );
}
export function UsageDetailPanel({ usage }: { usage: UsageSnapshot }) {
  const activeModel = useSyncExternalStore(
    subscribeHerbModel,
    readHerbModel,
    () => "herb-latest" as const,
  );
  const telemetry = useSyncExternalStore(
    subscribeLastTelemetry,
    readLastTelemetry,
    () => null,
  );
  return (
    <>
      <div className="usage-key">
        <strong>Herb inference endpoint</strong>
        <span>
          Model: {activeModel}
          {telemetry?.upstream
            ? ` · ${telemetry.upstream}${telemetry.upstreamMs != null ? ` (${telemetry.upstreamMs}ms)` : ""}${telemetry.cache ? ` · ${telemetry.cache}` : ""}`
            : ""}
        </span>
      </div>
      <p className="usage-scope">
        Session metrics count requests made from this browser tab.
      </p>
      <div className="usage-metrics">
        <div>
          <span>Requests attempted</span>
          <strong>{usage.requests.toLocaleString()}</strong>
          <small>This browser session</small>
        </div>
        <div>
          <span>Input tokens</span>
          <strong>{usage.tokens.toLocaleString()}</strong>
          <small>
            {usage.estimatedTokens
              ? `${usage.estimatedTokens.toLocaleString()} estimated · remainder reported`
              : "Reported by Herb"}
          </small>
        </div>
        <div>
          <span>Output tokens</span>
          <strong>
            {usage.outputTokens.toLocaleString()}
            {usage.unknownOutputCalls > 0 ? "+" : ""}
          </strong>
          <small>
            {usage.unknownOutputCalls > 0
              ? `Reported only · ${usage.unknownOutputCalls} ${usage.unknownOutputCalls === 1 ? "call" : "calls"} unreported`
              : "Reported · never estimated"}
          </small>
        </div>
        <div>
          <span>Estimated input cost</span>
          <strong>{dollars(usage.cost)}</strong>
          <small>Reference rate, not billed amount</small>
        </div>
      </div>
      <p className="usage-price-source">
        Reference calculation: input tokens × ${INPUT_USD_PER_MILLION} ÷
        1,000,000. Reference estimate only; not a billed charge.
      </p>
      <div className="usage-limits">
        <Limit label="Token allowance" value={usage.account.tokens} />
        <Limit
          label="Request allowance / daily cap"
          value={usage.account.requests}
        />
      </div>
      <p className="field-hint">
        No quota percentage is shown without a reported cap. Reset:{" "}
        {usage.block?.resetAt
          ? new Date(usage.block.resetAt).toLocaleString()
          : "not reported"}
        .
      </p>
      <details className="usage-method">
        <summary>How these numbers are calculated</summary>
        <p>
          Successful calls use Herb’s returned input_tokens and output_tokens
          when present. Otherwise, input tokens are estimated as serialized
          request characters ÷ 4. Failed or cancelled calls without usage have
          unknown tokens and costs; they are not treated as free.
        </p>
        <p>
          The session ledger stores timestamps, example and endpoint names,
          request counts, input/output token counts and their reported or
          estimated source, per-call estimates, status, and running totals. No
          prompts, documents, or response content are stored here. The latest
          200 calls are listed; running totals retain all calls for this
          session.
        </p>
      </details>
      {usage.unknownCalls > 0 && (
        <p className="usage-scope">
          {usage.unknownCalls} calls have unknown token usage and cost. Totals
          are incomplete.
        </p>
      )}
      <div className="usage-table">
        <table>
          <caption>Per-call activity · newest first</caption>
          <thead>
            <tr>
              <th>Time / example</th>
              <th>Input / output tokens</th>
              <th>Estimated input cost</th>
            </tr>
          </thead>
          <tbody>
            {usage.entries.map((e, i) => (
              <tr key={`${e.timestamp}-${i}`}>
                <td>
                  <strong>{e.example}</strong>
                  <small>
                    {new Date(e.timestamp).toLocaleTimeString()} · {e.status}
                  </small>
                  <code>{e.endpoint}</code>
                </td>
                <td>
                  {e.inputTokens?.toLocaleString() ?? "Unknown"} /{" "}
                  {e.outputTokens?.toLocaleString() ?? "—"}
                  <small>{e.tokenSource}</small>
                </td>
                <td>
                  {e.estimatedCost === null
                    ? "Unknown"
                    : dollars(e.estimatedCost)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!usage.entries.length && (
          <p className="usage-empty">
            No live calls yet. Run any Herb example to see its usage here. Mock
            runs do not consume tokens.
          </p>
        )}
      </div>
    </>
  );
}
