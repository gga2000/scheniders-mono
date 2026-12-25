import Image from "next/image";
import { isOptimizableImageHost } from "../../../helpers/image";

/** A photo that fills its (positioned) parent; an unknown host is served as is. */
export function Photo({
  src,
  alt,
  sizes,
  priority = false,
  className = "object-cover",
}: {
  src: string;
  alt: string;
  sizes: string;
  priority?: boolean;
  className?: string;
}) {
  return (
    <Image
      src={src}
      alt={alt}
      fill
      sizes={sizes}
      priority={priority}
      unoptimized={!isOptimizableImageHost(src)}
      className={className}
    />
  );
}
