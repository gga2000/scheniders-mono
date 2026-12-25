import { useSyncExternalStore } from "react";

function subscribe(onChange: () => void) {
  const id = setInterval(onChange, 1000);
  return () => clearInterval(id);
}

/** Baghdad is three hours ahead of UTC the whole year. */
const BAGHDAD = 180;

/** Minutes since midnight in Baghdad, or null while the page is still on the server. */
export function useMinute(): number | null {
  return useSyncExternalStore(
    subscribe,
    () => Math.floor(Date.now() / 60000 + BAGHDAD) % 1440,
    () => null,
  );
}
