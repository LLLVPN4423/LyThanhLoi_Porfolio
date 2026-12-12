"use client";

import { useSyncExternalStore } from "react";
import { clearGpuFailures, getQuality, probeCaps, subscribeQuality } from "./quality";

const STORAGE_KEY = "mythos-depth";

let preference: boolean | null = null;
const listeners = new Set<() => void>();

function webglSupported(): boolean {
  return probeCaps().webgl > 0;
}

function readPreference(): boolean {
  if (preference !== null) return preference;
  const q = new URLSearchParams(window.location.search).get("depth");
  if (q === "0" || q === "off") preference = false;
  else if (q === "1" || q === "on") preference = true;
  else {
    try {
      preference = window.localStorage.getItem(STORAGE_KEY) !== "off";
    } catch {
      preference = true;
    }
  }
  return preference;
}

/** Depth renders when WebGL exists, the visitor wants it, and quality has not fallen back to 2D. */
function getSnapshot(): boolean {
  return webglSupported() && readPreference() && getQuality().tier !== "fallback";
}

/** Non-hook read for boot code (client only). */
export function isDepthEnabled(): boolean {
  return getSnapshot();
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  const off = subscribeQuality(cb);
  return () => {
    listeners.delete(cb);
    off();
  };
}

/** Whether the dimensional (WebGL) layer should render. Server render: always false. */
export function useDepthEnabled(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, () => false);
}

export function useDepthSupported(): boolean {
  return useSyncExternalStore(subscribe, webglSupported, () => false);
}

export function setDepthEnabled(on: boolean) {
  preference = on;
  try {
    window.localStorage.setItem(STORAGE_KEY, on ? "on" : "off");
  } catch {
    /* private mode — preference stays in memory */
  }
  if (on) clearGpuFailures();
  listeners.forEach((l) => l());
}
