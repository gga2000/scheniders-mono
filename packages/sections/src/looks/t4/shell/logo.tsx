import Image from "next/image";
import { isOptimizableImageHost } from "../../../helpers/image";
import { ShopName } from "./shop-name";

/** The shop's mark at its own proportions; its name when it has no logo. */
export function Logo({ src, name }: { src: string | null; name: string }) {
  if (!src) return <ShopName as="span" place="bar" name={name} />;
  return <Image src={src} alt={name} width={160} height={48} unoptimized={!isOptimizableImageHost(src)} />;
}
