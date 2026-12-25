"use client";

import { useState } from "react";

/**
 * A page that reads itself again gets a freshly signed link to the same file
 * each time. Keep the first one, so the browser does not download a picture
 * again on every read and a voice note that is playing does not restart; take
 * the newest only when the kept one stops working (it lasts 15 minutes).
 */
export function useKeptLink(url: string): [string, () => void] {
  const [src, setSrc] = useState(url);
  return [src, () => setSrc(url)];
}
