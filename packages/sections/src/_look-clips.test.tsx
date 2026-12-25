// A merchant's clip plays in the cards of every look. A look draws its own
// card, so a new one can forget it: put <CardClip> right after the photo.

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { t1Looks } from "./looks/t1";
import { t2Looks } from "./looks/t2";
import { t3Looks } from "./looks/t3";
import { t4Looks } from "./looks/t4";
import type { Product } from "./types";

const grids = [t1Looks, t2Looks, t3Looks, t4Looks].flatMap((pack) => Object.entries(pack.grids ?? {}));

const product: Product = {
  id: "p1",
  name: "Product",
  price: 20_000,
  image_url: "https://x.example/p.jpg",
  stock_quantity: 5,
  clip: { url: "https://x.example/c.mp4", seconds: 6, sound: false },
};

describe("clips in the looks' cards", () => {
  it.each(grids)("%s plays the clip, and not once it is sold out", (_id, { Card }) => {
    const draw = (p: Product) => renderToStaticMarkup(<Card product={p} locale="ar" index={0} priority={false} />);
    expect(draw(product)).toContain(`data-clip="${product.clip!.url}"`);
    expect(draw({ ...product, stock_quantity: 0 })).not.toContain("data-clip=");
    expect(draw({ ...product, clip: undefined })).not.toContain("data-clip=");
  });
});
