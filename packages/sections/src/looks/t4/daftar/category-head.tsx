import type { CSSProperties } from "react";
import type { SectionRenderContext } from "../../../_types";
import { categoryName } from "../shell/category-name";
import { LookCategoryHead } from "../shell/look-category-head";
import { Photo } from "../shell/photo";
import { namesOf, sceneFor } from "../shell/scene";
import { WORLDS } from "./worlds";

/** The top of a category's page: the world it has in the book, its name in
 *  the sky. A category no world is for has its name on the blue. */
export function DaftarCategoryHead({ ctx }: { ctx: SectionRenderContext }) {
  if (!ctx.category) return null;
  const scene = sceneFor(namesOf(ctx.category), WORLDS);
  if (!scene) return <LookCategoryHead ctx={ctx} className="t4n-heading" />;
  return (
    <div className="t4n-heading t4n-world" data-text={scene.text} style={{ "--tone": scene.tone } as CSSProperties}>
      <Photo src={scene.image_url} alt="" sizes="100vw" priority />
      <h1>{categoryName(ctx.category, ctx.runtime.locale)}</h1>
      {ctx.category.description && <p>{ctx.category.description}</p>}
    </div>
  );
}
