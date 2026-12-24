"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Says the order total to a screen reader when it changes (a new quantity, an
 * offer, a discount). Nothing on the first paint: the total is on the page to
 * read. Put it inside the total's own row, so it adds no gap of its own.
 */
export function TotalStatus({ label, total }: { label: string; total: string }) {
  const last = useRef(total);
  // null until the page is live, so the server's HTML stays as it was.
  const [spoken, setSpoken] = useState<string | null>(null);
  useEffect(() => {
    const changed = last.current !== total;
    last.current = total;
    setSpoken(changed ? `${label}: ${total}` : "");
  }, [label, total]);

  if (spoken === null) return null;
  return (
    <span role="status" className="sr-only">
      {spoken}
    </span>
  );
}
