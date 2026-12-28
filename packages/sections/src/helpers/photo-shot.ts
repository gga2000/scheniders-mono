// How a photo lies on the screen: the whole picture, the part of it that shows,
// and the corners the boxes around it round. What flies from one photo to
// another (photo-flight) and what grows out of one (pdp_gallery.large) starts and
// lands by it.

export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** A photo as it lies on the screen. */
export interface Shot {
  /** The whole picture, with what object-fit and the boxes around it cut off. */
  whole: Box;
  /** The part that is not cut off. */
  seen: Box;
  /** Radius of that part's corners, from the top left one, clockwise. */
  round: number[];
}

export interface Pose {
  transform: string;
  clipPath: string;
}

/** How the copy, laid out as `home`, comes to lie as the photo in `shot`. */
export function pose(home: Box, { whole, seen, round }: Shot): Pose {
  const x = (whole.right - whole.left) / (home.right - home.left);
  const y = (whole.bottom - whole.top) / (home.bottom - home.top);
  const cut = [(seen.top - whole.top) / y, (whole.right - seen.right) / x, (whole.bottom - seen.bottom) / y, (seen.left - whole.left) / x];
  return {
    transform: `translate(${whole.left - home.left}px,${whole.top - home.top}px) scale(${x},${y})`,
    clipPath: `inset(${cut.map((length) => `${length}px`).join(" ")} round ${round.map((radius) => `${radius / x}px`).join(" ")})`,
  };
}

const px = (length: string) => parseFloat(length) || 0;
/** A photo on a round plate has its corners in percent of its own width. */
const radius = (length: string, { left, right }: Box) => (length.endsWith("%") ? (px(length) * (right - left)) / 100 : px(length));

/** `picture` tells the shape of the photo's file: the photo itself may still be loading. */
function lie(photo: HTMLImageElement, picture: HTMLImageElement) {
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
  return { style, outer, box, whole: { left, top, right: left + width, bottom: top + height } };
}

/** Where the whole picture lies. Its box may change without moving it. */
export const wholeOf = (photo: HTMLImageElement, picture: HTMLImageElement): Box => lie(photo, picture).whole;

export function shotOf(photo: HTMLImageElement, picture: HTMLImageElement): Shot {
  const { style, outer, box, whole } = lie(photo, picture);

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
      return here ? Math.max(round, Math.min(most, radius(look[name], edges))) : round;
    }, 0);
  const round = [
    corner("top", "left", "borderTopLeftRadius"),
    corner("top", "right", "borderTopRightRadius"),
    corner("bottom", "right", "borderBottomRightRadius"),
    corner("bottom", "left", "borderBottomLeftRadius"),
  ];
  return { whole, seen, round };
}

export const meet = (a: Box, b: Box): Box => ({
  left: Math.max(a.left, b.left),
  top: Math.max(a.top, b.top),
  right: Math.min(a.right, b.right),
  bottom: Math.min(a.bottom, b.bottom),
});
