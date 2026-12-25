// The page's one clip player. It owns a single <video> and moves it between the
// marks (clip-mark), so two clips can never play together. A mark's clip starts
// only when its photo has been still on the screen for a moment; when it ends
// the photo comes back and the next clip in view takes its turn.
//
// Loaded after the page has finished (clip-player-loader), never before.

import { lineCarriesClips } from "./clip-connection";

/** How often the page is looked at again: covers scrolling, cards that arrived
 *  later (show more, search) and marks React swapped, with no observers. */
const LOOK_EVERY_MS = 700;
/** A clip that has not started by now is on a line too weak for it. */
const START_WITHIN_MS = 6000;
/** Stuck in the middle for this long: back to the photo. */
const STALL_MS = 2500;
/** The photo rests this long between two plays. */
const REST_MS = 1600;
/** Each clip plays this many times by itself on a page, then it rests. */
const PLAYS = 2;
/** Different clips one visit downloads by itself. */
const CLIPS_PER_VISIT = 12;
/** Kept for the visit: the line proved too weak. */
const WEAK_KEY = "bk-clips-weak";
const SEEN_KEY = "bk-clips-seen";

/** How much of the photo is on the screen, 0 to 1. */
export function shareInView(rect: Pick<DOMRect, "top" | "bottom" | "left" | "right" | "width" | "height">, width: number, height: number): number {
  if (rect.width <= 0 || rect.height <= 0) return 0;
  const w = Math.min(rect.right, width) - Math.max(rect.left, 0);
  const h = Math.min(rect.bottom, height) - Math.max(rect.top, 0);
  return w <= 0 || h <= 0 ? 0 : (w * h) / (rect.width * rect.height);
}

const SEEN_ENOUGH = 0.7;

/** Storage can be closed (private tabs, blocked cookies): then nothing is remembered. */
function readVisit(key: string): string | null {
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
}
function writeVisit(key: string, value: string): void {
  try {
    sessionStorage.setItem(key, value);
  } catch {
    // Not remembered; the page still works.
  }
}

/** Starts the player for this page. Returns its stop. */
export function startClipPlayer(): () => void {
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  const video = document.createElement("video");
  video.playsInline = true;
  video.muted = true;
  video.preload = "auto";
  video.tabIndex = -1;
  video.setAttribute("aria-hidden", "true");

  const plays = new Map<string, number>();
  const broken = new Set<string>();
  const seen = new Set((readVisit(SEEN_KEY) ?? "").split(" ").filter(Boolean));
  let weak = readVisit(WEAK_KEY) !== null;
  let current: HTMLElement | null = null;
  /** The shopper pressed play: the weak-line and calm-motion rules step aside. */
  let asked = false;
  let restUntil = 0;
  let waiting: ReturnType<typeof setTimeout> | undefined;
  let lastTops = "";

  const badge = (mark: HTMLElement | null) => mark?.querySelector<HTMLButtonElement>("button[data-clip-badge]") ?? null;
  const describe = (mark: HTMLElement | null) => {
    const button = badge(mark);
    if (!button) return;
    const playing = mark?.hasAttribute("data-playing");
    if (button.dataset.sound) button.dataset.sound = video.muted ? "off" : "on";
    const label = !playing ? button.dataset.labelPlay : video.muted ? button.dataset.labelUnmute : button.dataset.labelMute;
    if (label) button.setAttribute("aria-label", label);
  };

  const stop = (rest = REST_MS) => {
    clearTimeout(waiting);
    const mark = current;
    current = null;
    asked = false;
    if (!mark) return;
    mark.removeAttribute("data-playing");
    video.pause();
    video.muted = true;
    describe(mark);
    restUntil = performance.now() + rest;
    mark.dispatchEvent(new CustomEvent("bk-clip", { bubbles: true, detail: false }));
  };

  const giveUp = () => {
    // Asked for by hand: only this try ends. By itself: no more clips this visit.
    if (!asked) {
      weak = true;
      writeVisit(WEAK_KEY, "1");
    }
    stop();
    // Drops the download as well as the picture.
    video.removeAttribute("src");
    video.load();
  };

  const play = (mark: HTMLElement, byHand: boolean) => {
    const url = mark.dataset.clip;
    if (!url) return;
    stop(0);
    current = mark;
    asked = byHand;
    mark.prepend(video);
    if (video.getAttribute("src") !== url) video.src = url;
    else video.currentTime = 0;
    waiting = setTimeout(giveUp, START_WITHIN_MS);
    video.play().catch((error: unknown) => {
      // Moved on before it started, or the phone refuses to play by itself
      // (battery saver): the photo stays, and a tap still plays it.
      if (error instanceof DOMException && error.name === "AbortError") return;
      if (current !== mark) return;
      if (error instanceof DOMException && error.name === "NotAllowedError") plays.set(url, PLAYS);
      else broken.add(url);
      stop();
    });
  };

  const onPlaying = () => {
    clearTimeout(waiting);
    if (!current) return;
    const url = current.dataset.clip ?? "";
    if (!seen.has(url)) {
      seen.add(url);
      writeVisit(SEEN_KEY, [...seen].join(" "));
    }
    current.setAttribute("data-playing", "");
    describe(current);
    current.dispatchEvent(new CustomEvent("bk-clip", { bubbles: true, detail: true }));
  };
  const onWaiting = () => {
    if (!current?.hasAttribute("data-playing")) return;
    clearTimeout(waiting);
    waiting = setTimeout(giveUp, STALL_MS);
  };
  const onEnded = () => {
    const url = current?.dataset.clip;
    if (url) plays.set(url, (plays.get(url) ?? 0) + 1);
    stop();
  };
  const onError = () => {
    // Clearing the source on purpose also reports an error; nothing is current then.
    const url = current?.dataset.clip;
    if (!url) return;
    broken.add(url);
    stop();
  };

  const inView = (mark: HTMLElement) => shareInView(mark.getBoundingClientRect(), window.innerWidth, window.innerHeight);

  const look = () => {
    if (document.hidden) return;
    if (current && (!current.isConnected || inView(current) < 0.4)) stop(0);
    if (current) return;
    const marks = [...document.querySelectorAll<HTMLElement>("[data-clip]")].filter((m) => inView(m) >= SEEN_ENOUGH);
    // Still moving since the last look: whatever is passing by is not being watched.
    const tops = marks.map((m) => Math.round(m.getBoundingClientRect().top)).join();
    const still = tops === lastTops;
    lastTops = tops;
    if (!still || marks.length === 0 || performance.now() < restUntil) return;
    if (weak || reduced.matches || !lineCarriesClips()) return;
    const next = marks
      .flatMap((m, i) => {
        const url = m.dataset.clip ?? "";
        const played = plays.get(url) ?? 0;
        const fits = played < PLAYS && !broken.has(url) && (seen.has(url) || seen.size < CLIPS_PER_VISIT);
        return fits ? [{ m, played, i }] : [];
      })
      // Whoever played least goes next, in reading order.
      .sort((a, b) => a.played - b.played || a.i - b.i)[0];
    if (next) play(next.m, false);
  };

  const onTap = (event: MouseEvent) => {
    const button = event.target instanceof Element ? event.target.closest("button[data-clip-badge]") : null;
    const mark = button?.closest<HTMLElement>("[data-clip]");
    if (!mark) return;
    if (current !== mark || !mark.hasAttribute("data-playing")) {
      broken.delete(mark.dataset.clip ?? "");
      play(mark, true);
      return;
    }
    video.muted = !video.muted;
    describe(mark);
  };
  const onHide = () => {
    if (document.hidden) stop(0);
  };

  video.addEventListener("playing", onPlaying);
  video.addEventListener("waiting", onWaiting);
  video.addEventListener("ended", onEnded);
  video.addEventListener("error", onError);
  document.addEventListener("click", onTap);
  document.addEventListener("visibilitychange", onHide);
  const timer = setInterval(look, LOOK_EVERY_MS);

  return () => {
    clearInterval(timer);
    stop(0);
    video.removeEventListener("playing", onPlaying);
    video.removeEventListener("waiting", onWaiting);
    video.removeEventListener("ended", onEnded);
    video.removeEventListener("error", onError);
    document.removeEventListener("click", onTap);
    document.removeEventListener("visibilitychange", onHide);
    video.removeAttribute("src");
    video.load();
    video.remove();
  };
}
