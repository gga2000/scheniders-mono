// A product's photo stays with the shopper: tapped on its card, it grows into
// the product page; on the way back, it returns to its card. One listener for
// the whole store, so no card and no product page has to know about it.
//
// What moves is a copy on a layer of its own that takes no touches and is gone
// when it lands; only transform, clip-path and opacity change. Nothing waits
// for it: the page opens when it opens, and when the photo is not there in
// time, or not on the screen, the page simply shows.

import { motionSpeed } from "./motion-speed";

const PRODUCT = 'a[href*="/products/"]';
/** What a card may carry inside its link that does not open the product. */
const CONTROL = "button, input, select, textarea, label, [role=button]";

/** Flight times at the kit's normal speed (--bk-duration-base 250ms). */
const OPEN_MS = 520;
const RETURN_MS = 440;
const EASE = "cubic-bezier(.32,.72,0,1)";
/** From here on the curve has all but arrived: the copy gives way to the real photo and to what lies on it. */
const GIVE_WAY = 0.65;

/** A page that takes longer than this after the tap opens without a flight. */
const WAIT_MS = 1000;
/** Once the page is there, its photo has this long to be there too. */
const LATE_MS = 250;
/** A product page's photo is at least this wide; smaller ones are the row under it. */
const MAIN_PX = 200;

interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** A photo as it lies on the screen. */
interface Shot {
  /** The whole picture, with what object-fit and the boxes around it cut off. */
  whole: Box;
  /** The part that is not cut off. */
  seen: Box;
  /** Radius of that part's corners, from the top left one, clockwise. */
  round: number[];
}

interface Pose {
  transform: string;
  clipPath: string;
}

interface Flight {
  copy: HTMLImageElement;
  /** Where the copy is laid out: as big as the product page shows it. */
  home: Box;
  /** What the copy lies in, moved along when the page shifts under the flight. */
  course: HTMLElement;
  /** The real photo it flies to, hidden until the copy gives way. */
  photo: HTMLImageElement;
  end: () => void;
}

/** What is needed of the Navigation API, which TypeScript does not know yet. */
interface NavigateEvent extends Event {
  navigationType: "push" | "replace" | "reload" | "traverse";
  hasUAVisualTransition: boolean;
}

/** Starts watching for taps on products and for the way back. Returns what stops it. */
export function watchPhotos(): () => void {
  let flight: Flight | undefined;
  /** The last tapped card, for the way back to a page that shows the product twice. */
  let tapped: Shot | undefined;
  let frame = 0;

  /** Asks on every frame until the answer is "done". One question at a time. */
  const each = (ask: () => boolean) => {
    cancelAnimationFrame(frame);
    const next = () => {
      if (!ask()) frame = requestAnimationFrame(next);
    };
    frame = requestAnimationFrame(next);
  };

  /** Waits for the next page to be there and then for `start` to find its photo, while a flight still makes sense. */
  const arrive = (there: () => boolean, start: (first: boolean) => boolean) => {
    let until = performance.now() + WAIT_MS;
    let arrived = false;
    each(() => {
      const now = performance.now();
      if (now > until) return true;
      const first = !arrived && there();
      if (first) {
        arrived = true;
        until = Math.min(until, now + LATE_MS);
      }
      return arrived && start(first);
    });
  };

  const fly = (copy: HTMLImageElement, home: Box, from: Pose, photo: HTMLImageElement, to: Pose, ms: number) => {
    const page = document.documentElement;
    const layer = document.createElement("div");
    layer.dataset.photoFlight = "";
    layer.setAttribute("aria-hidden", "true");
    // Part of the page, so it scrolls along, and under the header (40), which stays where it is.
    layer.style.cssText = `position:absolute;left:${scrollX}px;top:${scrollY}px;width:${page.clientWidth}px;height:${innerHeight}px;overflow:hidden;z-index:39;pointer-events:none`;
    copy.style.cssText = `position:absolute;left:${home.left}px;top:${home.top}px;width:${home.right - home.left}px;height:${home.bottom - home.top}px;max-width:none;transform-origin:0 0;will-change:transform`;
    const course = document.createElement("div");
    course.append(copy);
    layer.append(course);
    document.body.append(layer);
    photo.style.visibility = "hidden";
    // Just after going back the sections above take their real heights. That brings the page to where the shopper left it,
    // unless the browser scrolls along (scroll anchoring).
    page.style.overflowAnchor = "none";

    if (fileOf(photo) === fileOf(copy)) {
      // The picture at hand stands in for the real one until that has loaded.
      const { backgroundColor, objectFit, objectPosition } = getComputedStyle(photo);
      photo.style.background = `${backgroundColor} url("${copy.src}") ${objectFit === "fill" ? "0 0/100%" : `${objectPosition}/${objectFit}`} no-repeat content-box`;
      const clear = () => {
        photo.style.background = "";
      };
      photo.decode().then(() => {
        clear();
        if (photo.naturalWidth > copy.naturalWidth) copy.src = photo.currentSrc;
      }, clear);
    }

    // Filled at both ends: right after a fast scroll the browser starts it a frame late, and until then the copy must
    // not show at full size.
    const timing: KeyframeAnimationOptions = { duration: ms, easing: EASE, fill: "both" };
    // Two animations: the browser can carry the first alone while the new page keeps the main thread busy.
    const move = copy.animate({ transform: [from.transform, to.transform] }, timing);
    copy.animate({ clipPath: [from.clipPath, to.clipPath] }, timing);
    const fade = copy.animate({ opacity: [1, 0] }, { duration: ms * (1 - GIVE_WAY), delay: ms * GIVE_WAY, fill: "forwards" });

    const end = () => {
      cancelAnimationFrame(frame);
      copy.getAnimations().forEach((animation) => animation.cancel());
      layer.remove();
      photo.style.visibility = "";
      page.style.overflowAnchor = "";
      flight = undefined;
    };
    flight = { copy, home, course, photo, end };
    fade.finished.then(end, () => {});

    const start = photo.getBoundingClientRect();
    let last = { top: start.top, scroll: scrollY };
    let kept = 0;
    let aside = 0;
    let down = 0;
    each(() => {
      // The page has changed again under it.
      if (!photo.isConnected) {
        end();
        return true;
      }
      if (Number(fade.currentTime) >= ms * GIVE_WAY) photo.style.visibility = "";
      // When the page shifts by itself, the copy keeps its place on the screen and makes up for the shift on the way.
      // A photo that changes its size has not shifted: its card zooms it under the mouse.
      const { left, top, width } = photo.getBoundingClientRect();
      if (Math.abs(width - start.width) < 1) {
        const scrolled = scrollY - last.scroll;
        if (Math.abs(top - last.top + scrolled) > 1) {
          kept += scrolled;
          down += top - last.top;
        }
        aside = left - start.left;
        last = { top, scroll: scrollY };
      }
      const progress = move.effect?.getComputedTiming().progress ?? 0;
      layer.style.transform = `translateY(${kept}px)`;
      course.style.transform = `translate(${aside * progress}px,${down * progress}px)`;
      return false;
    });
  };

  const onClick = (event: MouseEvent) => {
    // Next.js has taken the tap for a change of page; a new tab or a plain link is the browser's.
    if (!event.defaultPrevented || !(event.target instanceof Element)) return;
    const link = event.target.closest<HTMLAnchorElement>(PRODUCT);
    if (!link || link.contains(event.target.closest(CONTROL))) return;
    flight?.end();
    cancelAnimationFrame(frame);
    const left = location.pathname;
    const photo = cardPhoto(link);
    const speed = flightSpeed();
    if (!photo || speed === 0) return;

    // Until the page is there the shopper may scroll on, and the photo may still be loading.
    const look = () => {
      if (photo.isConnected) tapped = loaded(photo) ? shotOf(photo, photo) : undefined;
    };
    look();
    arrive(
      () => {
        if (location.pathname !== left) return true;
        look();
        return false;
      },
      (first) => {
        if (!tapped || share(tapped.seen) === 0) return true;
        const main = biggest([...document.images].filter((image) => fileOf(image) === fileOf(photo)), MAIN_PX);
        if (!main) return false;
        const ms = OPEN_MS * speed;
        enter(ms, first);
        const target = shotOf(main, photo);
        fly(copyOf(photo), target.whole, pose(target.whole, tapped), main, pose(target.whole, target), ms);
        return true;
      },
    );
  };

  const onNavigate = (event: Event) => {
    const { navigationType, hasUAVisualTransition } = event as NavigateEvent;
    if (navigationType !== "traverse") return;
    cancelAnimationFrame(frame);
    const left = location.pathname;
    const air = flight;
    const photo = air?.photo ?? biggest([...document.images].filter((image) => loaded(image) && !image.closest(PRODUCT)), MAIN_PX);
    const speed = flightSpeed();
    // A phone whose own swipe slid the page back has shown the way already.
    if (!photo || photo.closest(PRODUCT) || !left.includes("/products/") || hasUAVisualTransition || speed === 0) {
      air?.end();
      return;
    }

    let copy: HTMLImageElement;
    let home: Box;
    let from: Pose;
    if (air) {
      // Caught in the air, it turns around where it is.
      const { transform, clipPath } = getComputedStyle(air.copy);
      const { left: x, top: y } = air.course.getBoundingClientRect();
      copy = air.copy;
      home = { left: air.home.left + x, top: air.home.top + y, right: air.home.right + x, bottom: air.home.bottom + y };
      from = { transform, clipPath };
      air.end();
    } else {
      const shot = shotOf(photo, photo);
      copy = copyOf(photo);
      home = shot.whole;
      from = pose(home, shot);
    }
    // It may show any of the product's photos: the section it stands in holds the card's one too.
    const files = [photo, ...(photo.closest("[data-section-type]")?.querySelectorAll("img") ?? [])].map(fileOf);
    const far = (image: HTMLImageElement) => {
      const box = image.getBoundingClientRect();
      return Math.hypot(box.left - (tapped?.seen.left ?? 0), box.top - (tapped?.seen.top ?? 0));
    };
    arrive(
      () => !photo.isConnected,
      (first) => {
        const card = [...document.querySelectorAll<HTMLAnchorElement>(PRODUCT)]
          .filter((link) => link.pathname === left)
          .flatMap((link) => cardPhoto(link) ?? [])
          .filter((image) => files.includes(fileOf(image)))
          .sort((a, b) => far(a) - far(b))[0];
        if (!card) return false;
        const ms = RETURN_MS * speed;
        enter(ms, first);
        fly(copy, home, from, card, pose(home, shotOf(card, copy)), ms);
        return true;
      },
    );
  };

  window.addEventListener("click", onClick);
  // `popstate` comes too late: by then the page that is left is gone. Without this API (iPhones before iOS 26.2) the
  // way back has no flight.
  const { navigation } = window as Window & { navigation?: EventTarget };
  navigation?.addEventListener("navigate", onNavigate);
  return () => {
    window.removeEventListener("click", onClick);
    navigation?.removeEventListener("navigate", onNavigate);
    cancelAnimationFrame(frame);
    flight?.end();
  };
}

/** 0 when nothing should fly: motion is off, the shopper saves data, or the phone has better use for its strength. */
function flightSpeed(): number {
  const phone: Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } } = navigator;
  // Chrome says 2 for a phone with up to 3 GB. iPhones do not tell their memory.
  const { deviceMemory: memory = 8, hardwareConcurrency: cores = 8 } = phone;
  const weak = memory <= 2 || cores <= 2 || (cores <= 4 && memory <= 4);
  return weak || phone.connection?.saveData ? 0 : motionSpeed();
}

/** How the copy, laid out as `home`, comes to lie as the photo in `shot`. */
function pose(home: Box, { whole, seen, round }: Shot): Pose {
  const x = (whole.right - whole.left) / (home.right - home.left);
  const y = (whole.bottom - whole.top) / (home.bottom - home.top);
  const cut = [(seen.top - whole.top) / y, (whole.right - seen.right) / x, (whole.bottom - seen.bottom) / y, (seen.left - whole.left) / x];
  return {
    transform: `translate(${whole.left - home.left}px,${whole.top - home.top}px) scale(${x},${y})`,
    clipPath: `inset(${cut.map((length) => `${length}px`).join(" ")} round ${round.map((radius) => `${radius / x}px`).join(" ")})`,
  };
}

const px = (length: string) => parseFloat(length) || 0;

/** `picture` tells the shape of the photo's file: the photo itself may still be loading. */
function shotOf(photo: HTMLImageElement, picture: HTMLImageElement): Shot {
  const style = getComputedStyle(photo);
  const outer = photo.getBoundingClientRect();
  const box = {
    left: outer.left + px(style.paddingLeft),
    top: outer.top + px(style.paddingTop),
    right: outer.right - px(style.paddingRight),
    bottom: outer.bottom - px(style.paddingBottom),
  };

  let width = box.right - box.left;
  let height = box.bottom - box.top;
  const shape = picture.naturalWidth / picture.naturalHeight;
  // Without object-fit the box takes the picture's shape as soon as that has loaded, and grows down from its top edge.
  const own = style.objectFit === "fill";
  if (own || width / height > shape === (style.objectFit === "cover")) height = width / shape;
  else width = height * shape;
  const [across, down] = own ? [0, 0] : style.objectPosition.split(" ").map((part) => (part.endsWith("%") ? px(part) / 100 : 0.5));
  const left = box.left + (box.right - box.left - width) * (across ?? 0.5);
  const top = box.top + (box.bottom - box.top - height) * (down ?? 0.5);
  const whole = { left, top, right: left + width, bottom: top + height };

  // What the boxes around it leave of that, and the corners they round.
  let seen = meet(whole, box);
  const frames: [Box, CSSStyleDeclaration][] = [[outer, style]];
  for (let part = photo.parentElement; part && part !== document.body; part = part.parentElement) {
    const look = getComputedStyle(part);
    if (look.overflowX === "visible") continue;
    const edges = part.getBoundingClientRect();
    frames.push([edges, look]);
    seen = meet(seen, edges);
  }
  const most = Math.max(0, Math.min(seen.right - seen.left, seen.bottom - seen.top) / 2);
  const corner = (y: "top" | "bottom", x: "left" | "right", name: "borderTopLeftRadius" | "borderTopRightRadius" | "borderBottomRightRadius" | "borderBottomLeftRadius") =>
    frames.reduce((round, [edges, look]) => {
      const here = Math.abs(edges[x] - seen[x]) < 2 && Math.abs(edges[y] - seen[y]) < 2;
      return here ? Math.max(round, Math.min(most, px(look[name]))) : round;
    }, 0);
  const round = [
    corner("top", "left", "borderTopLeftRadius"),
    corner("top", "right", "borderTopRightRadius"),
    corner("bottom", "right", "borderBottomRightRadius"),
    corner("bottom", "left", "borderBottomLeftRadius"),
  ];
  return { whole, seen, round };
}

const meet = (a: Box, b: Box): Box => ({
  left: Math.max(a.left, b.left),
  top: Math.max(a.top, b.top),
  right: Math.min(a.right, b.right),
  bottom: Math.min(a.bottom, b.bottom),
});

/** How much of a box is on the screen, from 0 to 1. */
function share(box: Box): number {
  const { left, top, right, bottom } = meet(box, { left: 0, top: 0, right: innerWidth, bottom: innerHeight });
  return right > left && bottom > top ? ((right - left) * (bottom - top)) / ((box.right - box.left) * (box.bottom - box.top)) : 0;
}

/** Whether its part of the page is on the screen. A section further down is not laid out yet, and asking for a size
 *  inside it would do that now: its wrapper (`_lazy-section`) answers for it. */
const near = (element: Element) => share((element.closest("[data-lazy]") ?? element).getBoundingClientRect()) > 0;

/** The page comes in under the flight: its sections stand in their places at once, without the entrance of
 *  `section-reveal`, and fade in. The header is the one the shopper already had. */
function enter(ms: number, first: boolean): void {
  for (const section of document.querySelectorAll(".schn-section:not([data-section-overlay]):not([data-section-chrome])")) {
    if (!near(section)) continue;
    const hidden = Number(getComputedStyle(section).opacity) < 1;
    section.classList.remove("reveal-init");
    // That entrance is a transition; an animation the shop gave a section goes on.
    section.getAnimations().forEach((animation) => animation instanceof CSSTransition && animation.finish());
    // What the shopper has already seen does not go away again.
    if (first || hidden) section.animate({ opacity: [0, 1] }, { duration: ms / 2, easing: "ease-out", fill: "backwards" });
  }
}

/** The biggest of these photos that shows, and not just as a strip at the edge. */
function biggest(images: Iterable<HTMLImageElement>, least = 24): HTMLImageElement | undefined {
  let found: HTMLImageElement | undefined;
  let most = 0;
  for (const image of images) {
    if (!near(image)) continue;
    const box = image.getBoundingClientRect();
    const { opacity, visibility } = getComputedStyle(image);
    const area = box.width * box.height;
    if (box.width < least || area <= most || share(box) < 0.3 || Number(opacity) < 0.5 || visibility !== "visible") continue;
    most = area;
    found = image;
  }
  return found;
}

/** The photo of a link's card: in the link, or beside it for as far up as everything belongs to that one product. */
function cardPhoto(link: HTMLAnchorElement): HTMLImageElement | undefined {
  for (let card: Element | null = link; card; card = card.parentElement) {
    const links = [...card.querySelectorAll<HTMLAnchorElement>(PRODUCT)];
    if (links.some((other) => other.pathname !== link.pathname)) return undefined;
    const photo = biggest(card.querySelectorAll("img"));
    if (photo) return photo;
  }
  return undefined;
}

const loaded = (photo: HTMLImageElement) => photo.complete && photo.naturalWidth > 0;

function copyOf(photo: HTMLImageElement): HTMLImageElement {
  const copy = new Image();
  copy.decoding = "sync";
  copy.src = photo.currentSrc || photo.src;
  return copy;
}

/** The file a photo shows, whichever size of it was asked for (`/_next/image?url=…&w=640`). */
function fileOf(photo: HTMLImageElement): string {
  const address = new URL(photo.currentSrc || photo.src, location.href);
  const { origin, pathname } = new URL(address.searchParams.get("url") ?? address, location.href);
  return origin + pathname;
}
