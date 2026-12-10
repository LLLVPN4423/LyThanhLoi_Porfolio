"use client";

import { useSyncExternalStore } from "react";

const STORAGE_KEY = "mythos-depth";

let supported: boolean | null = null;
let preference: boolean | null = null;
const listeners = new Set<() => void>();

function webglSupported(): boolean {
  if (supported !== null) return supported;
  try {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2") ?? canvas.getContext("webgl");
    supported = !!gl;
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
  } catch {
    supported = false;
  }
  return supported;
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

function getSnapshot(): boolean {
  return webglSupported() && readPreference();
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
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
  listeners.forEach((l) => l());
}
