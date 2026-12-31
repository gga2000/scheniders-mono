// =====================================================================
// The opening show of the home page
// =====================================================================
// One perfume after the other stands in its room. Each stays a few seconds
// while the camera moves in a little, then the light sweeps the next room
// over it. The picker row, the sticker and the buy bar follow the room in
// front. A tap on a small photo of the row brings that perfume at once.
//
// The show counts its own seconds, frame by frame, and only while it is on
// the screen: off it, it rests where it was. Where the phone asks for less
// motion it stands still, and the row still changes the perfume.
// =====================================================================

import { clamp, sunlight, sweep, type Maker } from "./motion";

/** How long one perfume stands, in seconds, and the last part of it that the next one takes to arrive. */
const SLOT = 3.4;
const ARRIVE = 0.22;
/** How far the camera moves in while a perfume stands, and on while it leaves. */
const PUSH = 0.03;
/** No frame counts for more than this: a tab that slept does not jump ahead. */
const LONGEST_FRAME = 0.1;

const arrived = (img: HTMLImageElement | null) => !img || (img.complete && img.naturalWidth > 0);

export const show: Maker = (root, env) => {
  const hero = root.querySelector<HTMLElement>("[data-rh-show]");
  if (!hero) return null;
  const acts = [...hero.querySelectorAll<HTMLElement>("[data-rh-act]")].map((el) => ({
    el,
    room: el.querySelector<HTMLElement>(".rh-sroom"),
    cam: el.querySelector<HTMLElement>(".rh-cam"),
    photo: el.querySelector<HTMLImageElement>(".rh-pic img"),
    sticker: el.querySelector<HTMLElement>(".rh-sticker"),
    light: el.hasAttribute("data-light"),
  }));
  const count = acts.length;
  if (count < 2) return null;
  const picks = [...hero.querySelectorAll<HTMLElement>("[data-rh-pick]")];
  const docks = [...hero.querySelectorAll<HTMLElement>("[data-rh-dk]")];
  const sun = hero.querySelector<HTMLElement>("[data-rh-sun]");

  // The other rooms' photos come once the first is drawn.
  const wake = window.setTimeout(() => {
    for (const img of hero.querySelectorAll<HTMLImageElement>("img[data-rh-src]")) {
      const { rhSrc, rhSrcset, rhSizes } = img.dataset;
      if (!rhSrc) continue;
      if (rhSizes) img.sizes = rhSizes;
      if (rhSrcset) img.srcset = rhSrcset;
      img.src = rhSrc;
    }
  }, 900);

  let seconds = 0;
  let last: number | null = null;
  let front = -1;
  let playing = false;

  /** The words and the buttons follow the room in front. */
  const bring = (index: number) => {
    if (front === index) return;
    front = index;
    const act = acts[index];
    if (!act) return;
    hero.toggleAttribute("data-light", act.light);
    for (const name of ["--on", "--glass"]) hero.style.setProperty(name, act.el.style.getPropertyValue(name));
    picks.forEach((pick, i) => {
      pick.classList.toggle("rh-on", i === index);
      if (i === index) pick.setAttribute("aria-current", "true");
      else pick.removeAttribute("aria-current");
    });
    docks.forEach((dock, i) => {
      dock.hidden = i !== index;
    });
  };

  function paint() {
    const slot = Math.floor(seconds / SLOT);
    const now = slot % count;
    const next = (now + 1) % count;
    const through = (seconds - slot * SLOT) / SLOT;
    // The next room waits for its photo.
    let w = clamp((through - (1 - ARRIVE)) / ARRIVE);
    if (w > 0 && !arrived(acts[next]?.photo ?? null)) {
      seconds = slot * SLOT + (1 - ARRIVE) * SLOT;
      w = 0;
    }
    const stay = clamp(through / (1 - ARRIVE));
    let edge = -1;
    acts.forEach((act, i) => {
      const here = i === now;
      const coming = i === next && w > 0;
      act.el.style.visibility = here || coming ? "visible" : "hidden";
      act.el.style.zIndex = coming ? "2" : here ? "1" : "0";
      if (act.room) {
        if (coming) edge = sweep(act.room, w);
        else sweep(act.room, 1);
      }
      if (act.cam) act.cam.style.transform = here ? `scale(${(1 + PUSH * stay + PUSH * w).toFixed(4)})` : "";
      // A sticker leaves as the light passes the middle, and the next one pops in after it.
      const lit = here ? (w <= 0.5 ? 1 - w * 2 : 0) : coming ? (w > 0.5 ? w * 2 - 1 : 0) : 0;
      act.sticker?.style.setProperty("--so", lit.toFixed(2));
      act.sticker?.style.setProperty("--sc", (0.7 + 0.3 * lit).toFixed(3));
    });
    sunlight(sun, edge, w);
    const showing = w > 0.5 ? next : now;
    bring(showing);
    picks[showing]?.style.setProperty("--pg", `${(showing === now ? stay * 100 : 0).toFixed(1)}%`);
  }

  function choose(event: Event) {
    const pick = (event.target as HTMLElement).closest<HTMLElement>("[data-rh-pick]");
    const index = pick ? picks.indexOf(pick) : -1;
    // The one in front is a link to its page; the others come forward first.
    if (index < 0 || index === front) return;
    event.preventDefault();
    seconds = index * SLOT;
    last = null;
    paint();
    env.request();
  }
  hero.addEventListener("click", choose);
  paint();

  return {
    update(time) {
      const box = hero.getBoundingClientRect();
      playing = !env.calm && box.bottom > box.height * 0.3 && box.top < env.vh;
      if (!playing) {
        last = null;
        return;
      }
      // Counted between two frame stamps: the first frame of a run adds nothing.
      if (last !== null) seconds += Math.min(LONGEST_FRAME, Math.max(0, (time - last) / 1000));
      last = time;
      paint();
    },
    busy: () => playing,
    destroy() {
      window.clearTimeout(wake);
      hero.removeEventListener("click", choose);
    },
  };
};
