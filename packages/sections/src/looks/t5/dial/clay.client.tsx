"use client";

import { useSyncExternalStore } from "react";

/* The scribes of Babylon had two marks: an upright wedge for one and a corner
   wedge for ten. Units are stacked in rows of three, tens stand beside them. */
const ONES = [[], [1], [2], [3], [3, 1], [3, 2], [3, 3], [3, 3, 1], [3, 3, 2], [3, 3, 3]];

function subscribe(onChange: () => void) {
  const id = setInterval(onChange, 1000);
  return () => clearInterval(id);
}

/** Baghdad is three hours ahead of UTC the whole year. */
const BAGHDAD = 180;

/** Minutes since midnight in Baghdad, or null while the page is still on the server. */
function useMinute(): number | null {
  return useSyncExternalStore(
    subscribe,
    () => Math.floor(Date.now() / 60000 + BAGHDAD) % 1440,
    () => null,
  );
}

function Numeral({ value, one, ten }: { value: number; one: string; ten: string }) {
  const tens = Math.floor(value / 10);
  const rows = ONES[value % 10] ?? [];
  /** Each mark is pressed a moment after the one before it. */
  const press = (order: number) => ({ animationDelay: `${order * 70}ms` });
  const before = (row: number) => rows.slice(0, row).reduce((sum, marks) => sum + marks, 0);
  return (
    <div className="bk-ms-number">
      {tens > 0 && (
        <div className="bk-ms-tens" style={{ gridTemplateColumns: `repeat(${Math.min(tens, 3)},auto)` }}>
          {Array.from({ length: tens }, (_, i) => (
            <img key={i} src={ten} alt="" style={press(i)} />
          ))}
        </div>
      )}
      {rows.length > 0 && (
        <div className="bk-ms-ones" data-rows={rows.length}>
          {rows.map((marks, row) => (
            <div key={row}>
              {Array.from({ length: marks }, (_, i) => (
                <img key={i} src={one} alt="" style={press(tens + before(row) + i)} />
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** The time in Baghdad right now, pressed into clay the way Babylon wrote it. */
export function ClayClock({ one, ten }: { one: string; ten: string }) {
  const now = useMinute();
  if (now === null) return null;
  const hour = Math.floor(now / 60) % 12 || 12;
  const minute = now % 60;
  return (
    <>
      <div className="bk-ms-clay" aria-hidden="true">
        <Numeral key={`h${hour}`} value={hour} one={one} ten={ten} />
        <Numeral key={`m${minute}`} value={minute} one={one} ten={ten} />
      </div>
      <time className="bk-ms-time">
        {hour}:{String(minute).padStart(2, "0")}
      </time>
    </>
  );
}
