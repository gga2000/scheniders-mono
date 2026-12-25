import type { LocaleCode } from "@scheniders/shared";
import { PagePartsBlock } from "../../../helpers/page-parts-block";
import type { ProductStory } from "./product-story";

/** The rest of what the shop wrote: more paragraphs, the facts as a list of
 *  name and value, and its own page parts. The look styles the classes. */
export function StoryExtras({ story, locale }: { story: ProductStory; locale: LocaleCode }) {
  if (story.paragraphs.length + story.facts.length + story.parts.length === 0) return null;
  return (
    <div className="t4st-more">
      {story.paragraphs.map((text, i) => (
        <p key={i}>{text}</p>
      ))}
      {story.facts.length > 0 && (
        <dl>
          {story.facts.map((f) => (
            <div key={f.name}>
              <dt>{f.name}</dt>
              <dd>
                <bdi>{f.value}</bdi>
              </dd>
            </div>
          ))}
        </dl>
      )}
      {story.parts.length > 0 && <PagePartsBlock parts={story.parts} locale={locale} look="express" />}
    </div>
  );
}
