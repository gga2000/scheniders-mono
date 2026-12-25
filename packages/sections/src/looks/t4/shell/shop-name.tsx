import type { CSSProperties } from "react";
import { nameWidth } from "../../../helpers/name-width";
import { isLatin } from "./name-fit";

/** The shop's name with its width on it, in ems, so that the styles can fit
 *  it in its place whatever its length: `--ems` is all of it, `--word` its
 *  longest word. */
export function ShopName({ as: Tag, place, name }: { as: "span" | "p" | "h2"; place: "bar" | "foot"; name: string }) {
  const word = Math.max(...name.trim().split(/\s+/).map(nameWidth));
  return (
    <Tag
      className={`t4-${place}-name`}
      data-latin={isLatin(name) || undefined}
      style={{ "--ems": nameWidth(name), "--word": word } as CSSProperties}
    >
      {name}
    </Tag>
  );
}
