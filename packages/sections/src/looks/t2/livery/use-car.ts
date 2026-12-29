"use client";

// The shopper's car, kept on this phone only: written on the plate at the
// top of the shop, read again on every product page.

import { useCallback, useEffect, useState } from "react";

const KEY = "schn-my-car";
const CHANGED = "schn-my-car";
const SAID = "schn-my-car-said";

export interface Car {
  name: string;
  year: string;
}
const NONE: Car = { name: "", year: "" };

/** The car kept on this phone; no name when there is none. */
export function savedCar(): Car {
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
    const sync = () => setCar(savedCar());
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

/** The shopper has said which car it is, whole, or taken it back: not every
 *  letter on the way there. The car in the opening answers with its lights. */
export function sayCar(car: Car): void {
  window.dispatchEvent(new CustomEvent<string>(SAID, { detail: car.name.trim() }));
}

export function onCarSaid(answer: (name: string) => void): () => void {
  const heard = (e: Event) => answer(e instanceof CustomEvent ? String(e.detail) : "");
  window.addEventListener(SAID, heard);
  return () => window.removeEventListener(SAID, heard);
}
