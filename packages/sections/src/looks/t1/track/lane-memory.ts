"use client";

// The lanes a shopper took, kept on this device per shop: one shoe number
// and one clothes letter. The opening section reopens the last one; the
// header paints it on every card (see LaneMark).

import { useMemo, useSyncExternalStore } from "react";
import { sizeFamily, type SizeFamily } from "./size-family";

export interface TakenLanes {
  number?: string;
  letter?: string;
  last?: SizeFamily;
}

const keyFor = (tenantId: string) => `bk-lane:${tenantId}`;
const listeners = new Set<() => void>();

function subscribe(onChange: () => void): () => void {
  listeners.add(onChange);
  window.addEventListener("storage", onChange);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("storage", onChange);
  };
}

function read(tenantId: string): string {
  try {
    return window.localStorage.getItem(keyFor(tenantId)) ?? "";
  } catch {
    // Storage is closed in some private windows: the lanes still open, they
    // are only not remembered.
    return "";
  }
}

function parse(raw: string): TakenLanes {
  if (!raw) return {};
  try {
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== "object") return {};
    const v = value as Record<string, unknown>;
    return {
      ...(typeof v.number === "string" ? { number: v.number } : {}),
      ...(typeof v.letter === "string" ? { letter: v.letter } : {}),
      ...(v.last === "number" || v.last === "letter" ? { last: v.last } : {}),
    };
  } catch {
    // Not ours, or cut short: read as nothing taken.
    return {};
  }
}

export function useTakenLanes(tenantId: string): TakenLanes {
  const raw = useSyncExternalStore(subscribe, () => read(tenantId), () => "");
  return useMemo(() => parse(raw), [raw]);
}

export function takeLane(tenantId: string, size: string): void {
  const family = sizeFamily(size);
  try {
    window.localStorage.setItem(keyFor(tenantId), JSON.stringify({ ...parse(read(tenantId)), [family]: size, last: family }));
  } catch {
    // Storage closed or full: see read().
    return;
  }
  for (const l of listeners) l();
}
