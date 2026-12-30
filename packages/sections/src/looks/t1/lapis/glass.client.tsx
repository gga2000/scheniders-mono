"use client";

import { useCallback, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { Drawn } from "./lens-motion";
import { CLOSE, useGlass } from "./use-glass";

interface GlassProps {
  label: string;
  /** The page is read from the left: the hand holds it from the lower right. */
  ltr: boolean;
  /** The row of photos it lies on. */
  track: Drawn;
  /** The same row again. `close` once somebody looks through the glass: from then
   *  on the photos in it are worth their larger files. */
  children: (close: boolean) => ReactNode;
}

export function Glass({ label, ltr, track, children }: GlassProps) {
  const view = useRef<HTMLDivElement>(null);
  const room = useRef<HTMLElement>(null);
  const home = useRef<HTMLElement>(null);
  const lens = useRef<HTMLDivElement>(null);
  const copy = useRef<HTMLDivElement>(null);
  const [laid, setLaid] = useState(false);
  const [close, setClose] = useState(false);
  const onLook = useCallback(() => setClose(true), []);
  const tap = useGlass({ view, room, home, lens, copy, track }, { onLaid: setLaid, onLook });

  return (
    <div ref={view} data-ltr={ltr || undefined} className="t1l-over" style={{ "--z": CLOSE } as CSSProperties}>
      <i ref={room} aria-hidden="true" className="t1l-over-room" />
      <i ref={home} aria-hidden="true" className="t1l-over-home" />
      <div ref={lens} className="t1l-lens">
        <div aria-hidden="true" data-turns="" className="t1l-lens-shade" />
        <div className="t1l-lens-in">
          <div aria-hidden="true" className="t1l-glass">
            <div ref={copy} className="t1l-copy">
              {children(close)}
            </div>
          </div>
          <i aria-hidden="true" data-turns="" className="t1l-grip" />
          <button type="button" aria-label={label} aria-pressed={laid} onClick={tap} className="t1l-open" />
          <i aria-hidden="true" data-turns="" className="t1l-rim" />
        </div>
      </div>
    </div>
  );
}
