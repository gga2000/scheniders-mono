// How a code gets into the bill: its field turns to paper from the side one
// reads from and a tick is drawn on it, the end gives way hole by hole, falls,
// turns into the saving on its way and lands in the bill's own row, which opens
// for it meanwhile.
//
// Loaded when somebody is about to type a code. The page underneath already
// shows where everything ends up (code-ticket.tsx, torn-end.tsx); what moves
// here stays filled until the page takes the end state on, and is then taken
// off in one go, so no frame is without the paper.
//
// Everything moves by transform, opacity and clip-path. Only the new row takes
// its room in the page: what stands under it makes way once.

import { motionSpeed } from "../helpers/motion-speed";

/** In ms, at the kit's normal speed. */
const FORM = 340;
/** A beat to read what the end says. */
const READ = 130;
const TEAR = 230;
const FALL = 400;

/** How far the end hangs down before it lets go, in degrees. */
const HANGS = 13;
const SETTLE = "cubic-bezier(.22,1,.36,1)";
const MOVE = "cubic-bezier(.4,0,.2,1)";

export interface Tear {
  /** Holds the field, the ticket and the bill. */
  root: HTMLElement;
  rtl: boolean;
  /** The code was typed just now: its field turns into the ticket first. */
  forms: boolean;
  landed: () => void;
}

/** Plays it once. Returns what takes it off the page. */
export function tear({ root, rtl, forms, landed }: Tear): () => void {
  const speed = motionSpeed();
  const find = (part: string) => root.querySelector<HTMLElement>(`[data-${part}]`);
  const end = find("ticket-end");
  const chip = find("ticket-chip");
  if (speed === 0 || !end || !chip || !inSight(end) || !inSight(chip)) {
    landed();
    return () => undefined;
  }

  const running: Animation[] = [];
  const play = (part: Element | null, frames: Keyframe[] | PropertyIndexedKeyframes, at: number, lasts: number, easing = MOVE, fill: FillMode = "both") => {
    if (part) running.push(part.animate(frames, { delay: at * speed, duration: lasts * speed, easing, fill }));
  };

  if (forms) {
    // Taken off again at its end: the end has to leave the ticket's own frame.
    play(find("code-ticket"), { clipPath: [rtl ? "inset(0 0 0 100%)" : "inset(0 100% 0 0)", "inset(0)"] }, 0, FORM, MOVE, "backwards");
    play(find("code-field"), { opacity: [1, 0] }, FORM * 0.5, FORM * 0.5);
    play(root.querySelector("[data-ticket-tick]"), { strokeDasharray: ["1", "1"], strokeDashoffset: [1, 0] }, FORM * 0.6, 240);
  }

  const from = end.getBoundingClientRect();
  const to = chip.getBoundingClientRect();
  const tears = forms ? FORM + READ : 0;
  const falls = tears + TEAR;

  // The holes hold for a moment, then they all give.
  const lean = rtl ? -HANGS : HANGS;
  const whole = TEAR + FALL;
  const dx = to.x + to.width / 2 - (from.x + from.width / 2);
  const dy = to.y + to.height / 2 - (from.y + from.height / 2);
  end.style.transformOrigin = rtl ? "100% 100%" : "0 100%";
  end.style.willChange = "transform";
  play(
    end,
    [
      { offset: 0, transform: "none", easing: "cubic-bezier(.4,0,.8,.6)" },
      { offset: (TEAR / whole) * 0.4, transform: `rotate(${lean * 0.2}deg)`, easing: "cubic-bezier(.3,0,.2,1)" },
      ...fall(dx, dy, lean).map(({ at, x, y, turn }) => ({
        offset: (TEAR + FALL * at) / whole,
        transform: `translate(${x}px, ${y}px) rotate(${turn}deg)`,
      })),
    ],
    tears,
    whole,
    "linear",
  );
  const fallen = running[running.length - 1];

  // On its way the end shrinks to a figure of the bill, and says the amount instead.
  play(find("end-paper"), { transform: ["none", `scale(${to.width / from.width}, ${to.height / from.height})`] }, falls + FALL * 0.1, FALL * 0.8);
  play(find("end-says"), { opacity: [1, 0], transform: ["none", "scale(.7)"] }, falls + FALL * 0.25, FALL * 0.35);
  const amount = chip.firstElementChild?.cloneNode(true) as HTMLElement | undefined;
  if (amount) {
    amount.setAttribute("aria-hidden", "true");
    Object.assign(amount.style, { position: "absolute", left: "50%", top: "50%", translate: "-50% -50%", whiteSpace: "nowrap", color: getComputedStyle(chip).color });
    end.append(amount);
    play(amount, { opacity: [0, 1], transform: ["scale(1.35)", "none"] }, falls + FALL * 0.4, FALL * 0.4);
  }

  // The figure that stood in the row, when the row was there already.
  play(find("ticket-old"), { opacity: [1, 0] }, falls + FALL * 0.7, FALL * 0.25);
  const row = find("ticket-row");
  if (row) {
    const room = row.getBoundingClientRect().height + parseFloat(getComputedStyle(row).marginTop);
    play(row, { marginBottom: [`${-room}px`, "0px"] }, tears, TEAR + FALL * 0.3, SETTLE);
    play(row, { opacity: [0, 1] }, falls + FALL * 0.6, FALL * 0.4);
  }

  // Cancelled = taken off the page: whoever did that shows the end state.
  void fallen.finished.then(landed, () => undefined);

  return () => {
    for (const animation of running) animation.cancel();
    amount?.remove();
    Object.assign(end.style, { transformOrigin: "", willChange: "" });
  };
}

/** Falls faster and faster, swings a little past level and lies still. Up to a bill above, it is tossed instead. */
function fall(dx: number, dy: number, lean: number): { at: number; x: number; y: number; turn: number }[] {
  const STEPS = 16;
  const down = dy >= 0;
  return Array.from({ length: STEPS + 1 }, (_, step) => {
    const at = step / STEPS;
    const left = 1 - at;
    return {
      at,
      x: dx * at * at * (3 - 2 * at),
      y: dy * (down ? at ** 1.9 : 1 - left ** 2.4),
      turn: lean * left * Math.cos(at * Math.PI * 1.15),
    };
  });
}

function inSight(part: HTMLElement): boolean {
  const { top, bottom, height } = part.getBoundingClientRect();
  return height > 0 && bottom > 0 && top < window.innerHeight;
}
