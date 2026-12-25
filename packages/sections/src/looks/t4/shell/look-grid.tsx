import type { LookGrid } from "../../types";
import { LookCategoryHead } from "./look-category-head";
import { LookHeading } from "./look-heading";

/** A look's grid from its class prefix: `t4s` draws `t4s-grid` in a
 *  `t4s-grid-box` under a `t4s-heading`. */
export function lookGridOf(prefix: string, Card: LookGrid["Card"], boxClassName = ""): LookGrid {
  const headingClass = `${prefix}-heading`;
  return {
    Card,
    gridClassName: `${prefix}-grid`,
    boxClassName: `${prefix}-grid-box ${boxClassName}`.trim(),
    Heading: ({ heading, subheading }) => <LookHeading heading={heading} subheading={subheading} className={headingClass} />,
    CategoryHead: ({ ctx }) => <LookCategoryHead ctx={ctx} className={headingClass} />,
  };
}
