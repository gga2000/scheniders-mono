// A product that is added jumps into the cart: a copy of the photo the shopper
// is looking at lifts off, shrinks and lands on the cart icon, which gives a
// little under it. One place for every add button (cart-store announces the
// add), so no button has to know about it.
//
// Only transform, opacity and clip-path move, on one element that is gone when
// it lands. Nothing waits for it: the cart holds the piece from the tap. There
// is no flight when the cart is not on screen, the photo never loaded, a scene
// of the page answers the add itself (`cartFlight.answered`), or motion is off
// (the merchant's brand kit or the shopper's phone).

import type { CartItem } from "@scheniders/shared";
import { cartFlight } from "./cart-bump";
import { onCartAdd } from "./cart-store";
import { motionSpeed } from "./motion-speed";
import { sheetFor } from "./photo-light";
import { hang } from "./photo-shot";

/** The cart as the page shows it now: a header's icon, the live search row's, or the bar at the bottom. */
const CART = 'header a[href$="/cart"], a[data-header-cart], a[data-search-live-cart], [data-cart-bar] a[href$="/cart"]';
/** In a shared basket, the people in it: the piece goes to all of them. */
const TOGETHER = "[data-group-bar] [data-group-faces]";

/** Flight time at the kit's normal speed (--bk-duration-base 250ms). */
const FLIGHT_MS = 620;
/** The photo while it flies. */
const TILE = 64;
/** More than this many in the air is a blur, not a message. */
const MOST = 3;

let inAir = 0;
let lastPress = { x: 0, y: 0 };

/** Starts watching for adds. Returns what stops it. */
export function watchCartAdds(): () => void {
  const remember = (event: PointerEvent) => (lastPress = { x: event.clientX, y: event.clientY });
  window.addEventListener("pointerdown", remember, { capture: true, passive: true });
  const stop = onCartAdd(fly);
  return () => {
    window.removeEventListener("pointerdown", remember, { capture: true });
    stop();
  };
}

function fly(item: CartItem): void {
  const speed = motionSpeed();
  if (speed === 0 || inAir >= MOST || cartFlight.answered?.(item.product_id)) return;
  const cart = [TOGETHER, CART].flatMap((place) => visible(document.querySelectorAll<HTMLElement>(place)))[0];
  const photo = photoOf(item);
  if (!cart || !photo) return;

  // The photo itself when it is on screen, else a small copy from under the finger.
  const seen = here(photo);
  const { box: hung, turn } = hang(photo);
  const from = seen
    ? new DOMRect(hung.left, hung.top, hung.right - hung.left, hung.bottom - hung.top)
    : new DOMRect(lastPress.x - TILE / 2, lastPress.y - TILE / 2, TILE, TILE);
  const to = cart.getBoundingClientRect();
  const dx = to.x + to.width / 2 - (from.x + from.width / 2);
  const dy = to.y + to.height / 2 - (from.y + from.height / 2);
  const ms = (FLIGHT_MS + Math.min(160, Math.hypot(dx, dy) / 5)) * speed;

  const box = document.createElement("div");
  box.setAttribute("aria-hidden", "true");
  box.dataset.cartFlight = "";
  Object.assign(box.style, {
    position: "fixed", left: `${from.x}px`, top: `${from.y}px`, width: `${from.width}px`, height: `${from.height}px`,
    zIndex: "90", pointerEvents: "none", willChange: "transform",
  });
  const rise = document.createElement("div");
  rise.style.cssText = "width:100%;height:100%;will-change:transform";
  const copy = document.createElement("img");
  copy.src = photo.currentSrc || photo.src;
  copy.alt = "";
  copy.style.cssText = `display:block;width:100%;height:100%;max-width:none;object-fit:${getComputedStyle(photo).objectFit === "contain" ? "contain" : "cover"}`;
  const sheet = sheetFor(photo, copy);
  sheet.style.cssText = "position:relative;width:100%;height:100%;isolation:isolate";
  // A painted shadow, not a blur filter: a cheap phone moves it for free.
  const shade = document.createElement("div");
  shade.style.cssText = `position:absolute;left:50%;top:50%;width:${TILE * 1.5}px;height:${TILE * 1.5}px;margin:${TILE * -0.6}px 0 0 ${TILE * -0.75}px;background:radial-gradient(closest-side,rgb(0 0 0/.3) 40%,transparent)`;
  rise.append(shade, sheet);
  box.append(rise);
  document.body.append(box);

  // The largest square inside the photo becomes the tile, whatever shape the photo has.
  const side = Math.min(from.width, from.height);
  const shut = `inset(${(from.height - side) / 2}px ${(from.width - side) / 2}px round ${side * 0.24}px)`;
  const tile = Math.min(1, TILE / side);
  const lean = Math.sign(dx || 1) * 9;

  // Up first, then across: the two run on their own curves, which is what bends the path.
  box.animate({ transform: ["none", `translate3d(${dx}px,0,0)`] }, { duration: ms, easing: "cubic-bezier(.6,0,.62,1)", fill: "forwards" });
  rise.animate({ transform: ["none", `translate3d(0,${dy}px,0)`] }, { duration: ms, easing: dy < 0 ? "cubic-bezier(.4,-.12,.3,1)" : "cubic-bezier(.45,-.35,.7,1)", fill: "forwards" });
  const landing = sheet.animate(
    [
      seen
        ? { transform: `scale(1) rotate(${turn.by}deg)`, clipPath: "inset(0 round 12px)", opacity: 1, easing: "cubic-bezier(.3,0,.2,1)" }
        : { transform: "scale(.3)", clipPath: shut, opacity: 0.2, easing: "cubic-bezier(.2,.9,.3,1)" },
      { transform: `scale(${tile}) rotate(${-lean / 2}deg)`, clipPath: shut, opacity: 1, offset: 0.42, easing: "cubic-bezier(.5,0,.8,.6)" },
      { transform: `scale(${tile * 0.6}) rotate(${lean}deg)`, clipPath: shut, opacity: 1, offset: 0.9 },
      { transform: `scale(${tile * 0.28}) rotate(${lean}deg)`, clipPath: shut, opacity: 0 },
    ],
    // Filled at both ends: the browser may start it a frame late, and until then the copy must not show at full size.
    { duration: ms, fill: "both" },
  );

  shade.animate(
    [
      { transform: "scale(.6)", opacity: 0 },
      { transform: "none", opacity: 1, offset: 0.42 },
      { transform: "scale(.2)", opacity: 0, offset: 0.92 },
      { transform: "scale(.2)", opacity: 0 },
    ],
    { duration: ms, fill: "both" },
  );

  inAir += 1;
  cartFlight.landsAt = performance.now() + ms * 0.92;
  const done = () => {
    inAir -= 1;
    box.remove();
  };
  landing.finished.then(done, done);
  cart.animate({ scale: [1, 0.88, 1.1, 1] }, { duration: 340 * speed, delay: ms * 0.9, easing: "cubic-bezier(.3,0,.3,1)" });
}

const onScreen = (element: Element): boolean => {
  const box = element.getBoundingClientRect();
  return box.width > 24 && box.height > 24 && box.bottom > 24 && box.right > 0 && box.top < innerHeight - 24 && box.left < innerWidth;
};

const visible = (elements: Iterable<HTMLElement>): HTMLElement[] =>
  [...elements].filter((element) => onScreen(element) && getComputedStyle(element).visibility !== "hidden");

/** On screen to stay: a sheet that slides out still shows its photos. */
const here = (image: Element): boolean => onScreen(image) && !image.closest("dialog:not([open])");

/** The loaded photo of the piece: on screen first, then the one nearest the finger. */
function photoOf(item: CartItem): HTMLImageElement | undefined {
  const name = item.image_url?.split(/[?#]/)[0].split("/").pop();
  if (!name) return undefined;
  const distance = (image: Element) => {
    const box = image.getBoundingClientRect();
    return Math.hypot(box.x + box.width / 2 - lastPress.x, box.y + box.height / 2 - lastPress.y) + (here(image) ? 0 : 1e6);
  };
  return [...document.images]
    .filter((image) => image.complete && image.naturalWidth > 0 && isFileOf(image, name) && !image.closest("[data-cart-flight]"))
    .sort((a, b) => distance(a) - distance(b))[0];
}

/** The page shows the photo through an address of its own (`/_next/image?url=…`) that carries the file's name. */
function isFileOf(image: HTMLImageElement, name: string): boolean {
  const address = image.currentSrc || image.src;
  return address.includes(name) || address.includes(encodeURIComponent(name));
}
