"use client";
import { useSyncExternalStore } from "react";
import { REQUEST_POLICY, RequestQueue } from "./requestRateLimit";
const listeners = new Set<() => void>();
const initial = { queued: 0, active: 0, nextStart: 0 };
let snapshot = initial;
let unthrottled = false;
export const browserRequestQueue = new RequestQueue(() => {
  snapshot = browserRequestQueue.status();
  listeners.forEach((listener) => listener());
});
export function isBrowserUnthrottled() {
  return unthrottled;
}
export function setBrowserUnthrottled(enabled: boolean) {
  unthrottled = enabled;
  browserRequestQueue.setPolicy(
    enabled
      ? { intervalMs: 0, maxConcurrent: 16, maxQueued: 200 }
      : {
          intervalMs: REQUEST_POLICY.intervalMs,
          maxConcurrent: REQUEST_POLICY.maxConcurrent,
          maxQueued: REQUEST_POLICY.maxQueued,
        },
  );
}
export function useRequestQueue() {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
    () => snapshot,
    () => initial,
  );
}
