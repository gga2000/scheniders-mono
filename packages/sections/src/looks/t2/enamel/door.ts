// The front of the fridge's door at every step of its way open, so that what
// hangs on it turns with it (kitchen.client.tsx).

/** Where the hinge stands, in hundredths of a step's width; how far the front
 *  is turned, in degrees; and from how far it is seen, in the same hundredths.
 *  Measured on the photos of the door. From the last one on, it is seen from
 *  its edge. */
const FRONT = [
  [46.2, -6.1, 106], [45.8, -26.3, 3999], [45, 33.2, 3318], [44.3, 39.7, 1563], [43.6, 46.7, 1128], [43, 53, 957], [42.5, 58.6, 872],
  [42, 63.6, 821], [41.1, 69.7, 779], [40.2, 72.5, 765], [39.2, 76.3, 751], [38.7, 79.4, 743], [38.2, 82.5, 736],
] as const;
/** The door turns away from the window: it loses this much of its light with every step. */
const DUSK = 0.045;

/** The style of the layer that lies on the door's front. */
export function onDoor(step: number) {
  const front = FRONT[step];
  if (!front) return { transform: "none", filter: "none", opacity: "0", visibility: "hidden" } as const;
  const [hinge, turn, far] = front;
  return {
    transform: `translateX(${hinge}cqw) perspective(${far}cqw) rotateY(${turn}deg)`,
    filter: step === 0 ? "none" : `brightness(${(1 - DUSK * step).toFixed(3)})`,
    opacity: String(Math.min(1, (FRONT.length - step) / 2.5)),
    visibility: "visible",
  } as const;
}
