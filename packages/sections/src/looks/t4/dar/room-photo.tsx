import { getImageProps } from "next/image";
import { isOptimizableImageHost } from "../../../helpers/image";

/** One room, two photos: the tall one on a phone, the wide one on a
 *  computer. The browser downloads only the one it shows. The first room's
 *  opens the page; one the shopper is about to walk into comes ahead. */
export function RoomPhoto({ tall, wide, alt, turn }: { tall: string; wide: string; alt: string; turn: "first" | "next" | "later" }) {
  const main = tall || wide;
  if (!main) return <div className="t4rw-blank" />;
  const common = { alt, sizes: "100vw", width: 1080, height: 1440 };
  const { props: img } = getImageProps({ ...common, src: main, priority: turn === "first", loading: turn === "next" ? "eager" : undefined, unoptimized: !isOptimizableImageHost(main) });
  const { props: big } = getImageProps({
    ...common,
    src: wide || main,
    width: 1920,
    height: 1080,
    unoptimized: !isOptimizableImageHost(wide || main),
  });
  return (
    <picture>
      {/* A plain host has no srcSet of its own: its one file is the source. */}
      <source media="(min-width: 900px)" srcSet={big.srcSet ?? big.src} sizes="100vw" />
      <img {...img} alt={alt} />
    </picture>
  );
}
