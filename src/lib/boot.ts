"use client";

import { useSyncExternalStore } from "react";

/**
 * Boot ledger for the MYTHOS loader. Every entry is a real unit of work (a module
 * download, a font face, a GPU bake, a scene build) — progress is never synthesised.
 * Group 1 gates entry; groups 2–3 continue in the background after entry.
 */

export type TaskState = "pending" | "active" | "done" | "failed" | "skipped";
export type TaskGroup = 1 | 2 | 3;

export type BootTask = {
  id: string;
  label: string;
  group: TaskGroup;
  /** Relative cost inside its group (drives the weighted progress figure). */
  weight: number;
  state: TaskState;
  /** Sub-step progress for multi-part tasks (0…1), only while active. */
  part: number;
  /** Short status shown in the ledger: "cached", "fallback", "timed out"… */
  note?: string;
  started?: number;
  ms?: number;
};

export type BootPhase = "loading" | "ready" | "entering" | "entered";

export type NetLedger = { bytes: number; requests: number; cached: number };

export type StageEvent = "loading" | "building" | "compiling" | "live" | "failed";

type Snapshot = {
  phase: BootPhase;
  tasks: BootTask[];
  /** Weighted completion of group 1 (settled tasks count; failures do not block). */
  progress: number;
  net: NetLedger;
  /** Latest stage reported by each dimensional stage (keyed by realm). */
  stages: Record<string, StageEvent>;
  /** performance.now() at which each phase was reached (measurement + debugging). */
  phaseAt: Partial<Record<BootPhase, number>>;
};

let snap: Snapshot = { phase: "loading", tasks: [], progress: 0, net: { bytes: 0, requests: 0, cached: 0 }, stages: {}, phaseAt: {} };
const listeners = new Set<() => void>();
const stageListeners = new Set<(key: string, ev: StageEvent) => void>();
let notifyQueued = false;

function emit() {
  if (notifyQueued) return;
  notifyQueued = true;
  // Coalesce bursts (resource entries, sub-steps) into one React update per frame.
  queueMicrotask(() => {
    notifyQueued = false;
    listeners.forEach((l) => l());
  });
}

function settled(t: BootTask) {
  return t.state === "done" || t.state === "failed" || t.state === "skipped";
}

function computeProgress(tasks: BootTask[]) {
  const req = tasks.filter((t) => t.group === 1);
  const total = req.reduce((a, t) => a + t.weight, 0);
  if (!total) return 0;
  const doneW = req.reduce((a, t) => a + (settled(t) ? t.weight : t.state === "active" ? t.weight * t.part : 0), 0);
  return Math.min(1, doneW / total);
}

function commit(tasks: BootTask[]) {
  snap = { ...snap, tasks, progress: computeProgress(tasks) };
  if (snap.phase === "loading" && tasks.some((t) => t.group === 1) && tasks.filter((t) => t.group === 1).every(settled)) {
    snap = { ...snap, phase: "ready", phaseAt: { ...snap.phaseAt, ready: performance.now() } };
    if (typeof document !== "undefined") document.documentElement.dataset.mythos = "ready";
  }
  emit();
}

function patch(id: string, p: Partial<BootTask>) {
  const tasks = snap.tasks.map((t) => (t.id === id ? { ...t, ...p } : t));
  commit(tasks);
}

export const boot = {
  get: () => snap,

  /** Registers tasks up front so the progress denominator never grows mid-load. */
  register(defs: Array<Pick<BootTask, "id" | "label" | "group" | "weight">>) {
    const known = new Set(snap.tasks.map((t) => t.id));
    const add = defs.filter((d) => !known.has(d.id)).map((d) => ({ ...d, state: "pending" as const, part: 0 }));
    if (add.length) commit([...snap.tasks, ...add]);
  },

  start(id: string) {
    const t = snap.tasks.find((x) => x.id === id);
    if (!t || t.state !== "pending") return;
    patch(id, { state: "active", started: performance.now(), part: 0 });
  },

  part(id: string, part: number) {
    const t = snap.tasks.find((x) => x.id === id);
    if (!t || t.state !== "active") return;
    patch(id, { part: Math.max(t.part, Math.min(1, part)) });
  },

  finish(id: string, state: "done" | "failed" | "skipped" = "done", note?: string) {
    const t = snap.tasks.find((x) => x.id === id);
    if (!t || settled(t)) return;
    const ms = t.started ? Math.round(performance.now() - t.started) : 0;
    patch(id, { state, note, ms, part: 1 });
  },

  /** Runs `fn` as task `id`; any throw marks the task failed instead of propagating. */
  async run<T>(id: string, fn: () => Promise<T>, opts: { timeoutMs?: number; note?: (v: T) => string | undefined } = {}) {
    boot.start(id);
    try {
      const v = await (opts.timeoutMs ? withTimeout(fn(), opts.timeoutMs) : fn());
      boot.finish(id, "done", opts.note?.(v));
      return v;
    } catch (err) {
      boot.finish(id, "failed", err instanceof TimeoutError ? "timed out" : "unavailable");
      console.warn(`[mythos-boot] ${id}`, err);
      return undefined;
    }
  },

  setPhase(phase: BootPhase) {
    if (snap.phase === phase) return;
    snap = { ...snap, phase, phaseAt: { ...snap.phaseAt, [phase]: performance.now() } };
    if (typeof document !== "undefined") document.documentElement.dataset.mythos = phase;
    emit();
  },

  net(n: NetLedger) {
    snap = { ...snap, net: n };
    emit();
  },

  /** Called by DimensionStage for every scene lifecycle step. */
  stage(key: string, ev: StageEvent) {
    if (snap.stages[key] === ev) return;
    snap = { ...snap, stages: { ...snap.stages, [key]: ev } };
    stageListeners.forEach((l) => l(key, ev));
    emit();
  },

  onStage(cb: (key: string, ev: StageEvent) => void) {
    stageListeners.add(cb);
    return () => stageListeners.delete(cb);
  },

  /** Resolves once the boot has reached (or passed) `phase`. */
  whenPhase(phase: BootPhase): Promise<void> {
    const order: BootPhase[] = ["loading", "ready", "entering", "entered"];
    const reached = () => order.indexOf(snap.phase) >= order.indexOf(phase);
    if (reached()) return Promise.resolve();
    return new Promise((resolve) => {
      const l = () => {
        if (!reached()) return;
        listeners.delete(l);
        resolve();
      };
      listeners.add(l);
    });
  },
};

class TimeoutError extends Error {}

export function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const id = setTimeout(() => reject(new TimeoutError(`timeout ${ms}ms`)), ms);
    p.then(
      (v) => {
        clearTimeout(id);
        resolve(v);
      },
      (e) => {
        clearTimeout(id);
        reject(e);
      },
    );
  });
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

const serverSnap = snap;

export function useBoot(): Snapshot {
  return useSyncExternalStore(subscribe, boot.get, () => serverSnap);
}

/** Phase only — components that just need to know whether the visitor has entered. */
export function useBootPhase(): BootPhase {
  return useSyncExternalStore(
    subscribe,
    () => snap.phase,
    () => "loading",
  );
}
