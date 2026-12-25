import type { SectionRenderContext } from "../../../_types";
import { categoryName } from "./category-name";
import { Title } from "./title";

/** A category page's name in the look's own heading (`t4s-heading` …). */
export function LookCategoryHead({ ctx, className }: { ctx: SectionRenderContext; className: string }) {
  if (!ctx.category) return null;
  return (
    <div className={className}>
      <Title as="h1" text={categoryName(ctx.category, ctx.runtime.locale)} />
      {ctx.category.description && <p>{ctx.category.description}</p>}
    </div>
  );
}
