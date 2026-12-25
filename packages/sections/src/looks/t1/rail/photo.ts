// Where the clothes rail sits in a photo that was taken on one. The look's
// own example photos are pieces cut out with their hangers, which end where
// the metal rail was, so the crop starts there and the drawn rail takes its
// place. Any other photo has a background and no rail to line up with, so it
// is a plate on a drawn clip hanger instead.

interface RailPhoto {
  /** Bottom edge of the photographed rail, as a share of the photo's height. */
  rail: number;
  /** Where each hanger's wire meets the rail, as a share of the width. */
  hooks: number[];
}

/** Width over height of the example photos. */
const PHOTO_RATIO = 876 / 1232;

const OWN_PHOTOS = "/example-products/looks/t1_rail/";
const RAIL_PHOTOS: Record<string, RailPhoto> = {
  p1: { rail: 0.0211, hooks: [0.502] },
  p2: { rail: 0.0211, hooks: [0.502] },
  p3: { rail: 0.0276, hooks: [0.498] },
  p4: { rail: 0.0276, hooks: [0.502] },
  p5: { rail: 0.0179, hooks: [0.505] },
  p6: { rail: 0.0227, hooks: [0.514] },
  p7: { rail: 0.0462, hooks: [0.503] },
  p8: { rail: 0.0471, hooks: [0.405, 0.51, 0.609] },
};

export function railPhoto(src: string | null | undefined): RailPhoto | null {
  const at = src?.indexOf(OWN_PHOTOS) ?? -1;
  if (!src || at < 0) return null;
  const name = src.slice(at + OWN_PHOTOS.length).replace(/\.webp$/, "");
  return Object.hasOwn(RAIL_PHOTOS, name) ? RAIL_PHOTOS[name] : null;
}

/** The photo box that puts the rail's lower edge on the top of a frame of
 *  `ratio` (width over height), and each hook's place in that frame. */
export function railCrop(photo: RailPhoto, ratio: number) {
  const height = 1 / (1 - photo.rail);
  const widen = (PHOTO_RATIO * height) / ratio;
  return {
    box: { top: `${-photo.rail * height * 100}%`, height: `${height * 100}%` },
    hooks: photo.hooks.map((x) => `${(0.5 + (x - 0.5) * widen) * 100}%`),
  };
}
