"use client";

import { useEffect, useState } from "react";

/**
 * A typed value once typing pauses for `ms`: a search box asks the server
 * once per pause, not once per key.
 */
export function useSettled<T>(value: T, ms = 300): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return settled;
}
