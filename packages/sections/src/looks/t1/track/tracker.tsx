// What the sport look adds to the tracker: the pitch the parcel runs up, with
// the goal at its far end and the ball beside the parcel. Where they stand is
// in `tracker.css.ts`; nothing in it needs code.

import { TrackStyle } from "./skin";

export function TrackPitch() {
  return (
    <>
      <TrackStyle />
      <i aria-hidden="true" className="t1k-way" />
      <div aria-hidden="true" className="t1k-goal">
        <i className="t1k-net" />
        <i className="t1k-frame" />
      </div>
      <i aria-hidden="true" className="t1k-ball-shadow" />
      <div aria-hidden="true" className="t1k-ball">
        <i />
      </div>
    </>
  );
}
