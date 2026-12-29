import { letterOf } from "./letter-of";

/** What stands in a product's photo place while it has none: the first letter
 *  of its name, as large as the place lets it be, in the store's title face.
 *  An empty frame reads as a picture that failed to load. A design sets its
 *  own colour and weight with `--bk-letter` and `--bk-letter-weight`. The
 *  name itself is written beside it, so it is not read out. */
export function NameLetter({ name }: { name: string }) {
  return (
    <span
      data-name-letter
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 grid place-items-center"
      style={{ containerType: "size" }}
    >
      <b
        style={{
          fontFamily: "var(--bk-font-display, inherit)",
          fontWeight: "var(--bk-letter-weight, 800)",
          fontSize: "54cqmin",
          lineHeight: 1,
          color: "var(--bk-letter, color-mix(in srgb, currentColor 24%, transparent))",
        }}
      >
        {letterOf(name)}
      </b>
    </span>
  );
}
