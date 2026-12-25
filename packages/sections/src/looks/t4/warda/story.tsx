import { readsRtl } from "../../../helpers/reading";
import { cn } from "../../../helpers/utils";
import { LookStyle } from "../shell/look-style";
import { StoryExtras } from "../shell/story-extras";
import type { StoryProps } from "../shell/story-types";
import { WARDA_STORY_CSS } from "./story.styles";

/** Deep green ground, the words in the shop's own hand, and the details
 *  hanging as paper tags from a length of satin. */
export function WardaStory({ story, heading, locale }: StoryProps) {
  return (
    <section className={cn("t4w-st", readsRtl(locale) && "[direction:rtl]")}>
      <LookStyle id="warda-story" css={WARDA_STORY_CSS} />
      {heading && <h2 data-i18n-field="heading_i18n">{heading}</h2>}
      {story.lead && <p className="t4w-st-lead">{story.lead}</p>}
      {story.features.length > 0 && (
        <div className="t4w-st-rail">
          <ul>
            {story.features.map((f) => (
              <li key={f.title + f.body}>
                <b>{f.title}</b>
                {f.body && <span>{f.body}</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
      <StoryExtras story={story} locale={locale} />
    </section>
  );
}
