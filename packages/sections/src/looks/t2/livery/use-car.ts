"use client";

// The shopper's car, kept on this phone only: written on the plate at the
// top of the shop, read again on every product page.

import { useCallback, useEffect, useState } from "react";

const KEY = "schn-my-car";
const CHANGED = "schn-my-car";

export interface Car {
  name: string;
  year: string;
}
const NONE: Car = { name: "", year: "" };

function read(): Car {
  try {
    const raw: unknown = JSON.parse(window.localStorage.getItem(KEY) ?? "null");
    if (!raw || typeof raw !== "object") return NONE;
    const { name, year } = raw as Record<string, unknown>;
    return { name: typeof name === "string" ? name.slice(0, 40) : "", year: typeof year === "string" ? year.replace(/\D/g, "").slice(0, 4) : "" };
  } catch {
    return NONE;
  }
}

/** The saved car and its setter; empty until the browser has read it. */
export function useCar(): [Car, (car: Car) => void] {
  const [car, setCar] = useState<Car>(NONE);
  useEffect(() => {
    const sync = () => setCar(read());
    sync();
    window.addEventListener(CHANGED, sync);
    return () => window.removeEventListener(CHANGED, sync);
  }, []);
  const save = useCallback((next: Car) => {
    setCar(next);
    try {
      window.localStorage.setItem(KEY, JSON.stringify(next));
      window.dispatchEvent(new Event(CHANGED));
    } catch {
      // Private browsing: the car stays for this page only.
    }
  }, []);
  return [car, save];
}

/** Latin digits, whatever keyboard they were typed on. */
export const latinDigits = (s: string): string =>
  s.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x6f0));
