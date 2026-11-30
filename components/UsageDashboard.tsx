"use client";
import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { fetchAccountUsage } from "../lib/fetchAccountUsage";
import {
  expireUsageBlock,
  initializeUsage,
  releaseUsageBlock,
  updateAccountUsage,
  useUsage,
} from "../lib/logUsageEntry";
import {
  isBrowserUnthrottled,
  useRequestQueue,
} from "../lib/browserRequestQueue";
import { REQUEST_POLICY } from "../lib/requestRateLimit";
import { UsageSummaryBadge } from "./UsageSummaryBadge";
import { UsageDetailPanel } from "./UsageDetailPanel";
export function UsageDashboard() {
  const usage = useUsage();
  const queue = useRequestQueue();
  const [open, setOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    initializeUsage();
    void fetchAccountUsage().then(updateAccountUsage);
  }, []);
  const needsClock =
    open ||
    [
      usage.block?.resetAt,
      usage.account.tokens?.resetAt,
      usage.account.requests?.resetAt,
    ].some((reset) => reset && Date.parse(reset) > now);
  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | undefined;
    const update = () => {
      expireUsageBlock();
      setNow(Date.now());
    };
    const sync = () => {
      clearInterval(timer);
      if (document.hidden) return;
      update();
      if (needsClock) timer = setInterval(update, 1000);
    };
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [needsClock]);
  const left = usage.block?.resetAt
    ? Math.max(0, Math.ceil((Date.parse(usage.block.resetAt) - now) / 1000))
    : null;
  return (
    <>
      <UsageSummaryBadge
        queueCount={queue.queued}
        usage={usage}
        onClick={() => {
          setOpen(true);
          dialog.current?.showModal();
        }}
      />
      <dialog
        className="usage-dialog"
        ref={dialog}
        onClose={() => setOpen(false)}
        aria-labelledby="usage-title"
        onClick={(e) => {
          if (e.target === dialog.current) dialog.current.close();
        }}
      >
        <div className="usage-dialog-head">
          <div>
            <span className="eyebrow">API ACTIVITY</span>
            <h2 id="usage-title">Usage & budget</h2>
          </div>
          <button
            className="icon-button"
            aria-label="Close usage dashboard"
            onClick={() => dialog.current?.close()}
          >
            <X size={18} />
          </button>
        </div>
        <div className="usage-dialog-body">
          <section
            className="usage-rate-policy"
            aria-label="Request rate policy"
          >
            <span className="eyebrow">PLAYGROUND REQUEST LIMITS</span>
            <h3>Steady requests. Visible limits.</h3>
            {isBrowserUnthrottled() && (
              <p>
                <strong>Rate limits lifted by server config</strong> (
                <code>TYPESAFE_DISABLE_RATE_LIMIT</code>): client pacing and
                server request caps are disabled for this session.
              </p>
            )}
            <p>
              <strong>
                {queue.active} active · {queue.queued}/
                {isBrowserUnthrottled() ? 200 : REQUEST_POLICY.maxQueued} queued
              </strong>
              {queue.queued > 0 &&
                ` · ${queue.active >= REQUEST_POLICY.maxConcurrent ? "Waiting for a running request" : `Next slot in ${Math.max(0, Math.ceil((queue.nextStart - now) / 1000))}s`}`}
            </p>
            <p>
              Default browser queue: one start every 1.2 seconds (at most
              50/minute), up to 2 active calls and 20 waiting (lifted when
              server unthrottled mode is active). Waiting requests cancel when
              their run is stopped.
            </p>
            <p>
              Default server limiter: 60 requests per rolling 60 seconds and 2
              concurrent calls per server instance unless lifted by server
              configuration.
            </p>
            {usage.rateLimit && (
              <p>
                Last server snapshot:{" "}
                <strong>
                  {usage.rateLimit.remaining}/{usage.rateLimit.limit} starts
                  remaining
                </strong>
                . This is a response-time snapshot, not a live account balance.
              </p>
            )}
            <p>
              Source: playground policy in <code>lib/requestRateLimit.ts</code>.
              Upstream HTTP 429 pauses calls until its reported reset; without a
              reset time, retry requires your action. No automatic retries or
              background replay.
            </p>
          </section>
          {usage.block && (
            <div className="quota-warning exhausted" role="status">
              <strong>
                {usage.block.kind === "rate_limit"
                  ? "Rate limited"
                  : "Service unavailable"}
              </strong>
              <p>{usage.block.message}</p>
              <p>
                {left !== null
                  ? `Retry available in ${Math.floor(left / 60)}m ${left % 60}s.`
                  : "The endpoint did not provide a reset time."}
              </p>
              {left === null && (
                <button className="button" onClick={releaseUsageBlock}>
                  Resume calls and retry
                </button>
              )}
            </div>
          )}
          {open && <UsageDetailPanel usage={usage} />}
        </div>
      </dialog>
    </>
  );
}
