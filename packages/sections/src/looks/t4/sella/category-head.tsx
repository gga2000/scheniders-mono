import type { CSSProperties } from "react";
import type { SectionRenderContext } from "../../../_types";
import { categoryName } from "../shell/category-name";
import { namesOf, sceneFor } from "../shell/scene";
import { SCENES } from "./scenes";

/** The top of a category's page, in the colour its room has on the home page. */
export function SellaCategoryHead({ ctx }: { ctx: SectionRenderContext }) {
  if (!ctx.category) return null;
  const scene = sceneFor(namesOf(ctx.category), SCENES);
  return (
    <div
      className="t4m-heading"
      data-text={scene?.text}
      style={scene ? ({ "--tone": scene.tone } as CSSProperties) : undefined}
    >
      <h1>{categoryName(ctx.category, ctx.runtime.locale)}</h1>
      {ctx.category.description && <p>{ctx.category.description}</p>}
    </div>
  );
}
