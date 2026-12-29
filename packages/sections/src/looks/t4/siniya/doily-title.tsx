import { fitsSmallDoily } from "./doily-fit";
import { Scallop } from "./scallop";

/** The title of one of a product's details on a round paper doily, or on a
 *  scalloped card when it is too long for one. */
export function DoilyTitle({ title }: { title: string }) {
  const round = fitsSmallDoily(title);
  return (
    <span className="t4s-st-doily" data-long={title.length > 12 || undefined} data-card={!round || undefined}>
      {round && <Scallop />}
      <b>{title}</b>
    </span>
  );
}
