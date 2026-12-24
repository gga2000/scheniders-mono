import { readsRtl } from "../../../helpers/reading";
import { cn } from "../../../helpers/utils";
import { LookStyle } from "../shell/look-style";
import { StoryExtras } from "../shell/story-extras";
import type { StoryProps } from "../shell/story-types";
import { SELLA_STORY_CSS } from "./story.styles";

/** The panel printed on the back of every packet, heavy rules and all, with
 *  only what the shop wrote on it. */
export function SellaStory({ story, heading, locale }: StoryProps) {
  return (
    <section className={cn("t4m-st", readsRtl(locale) && "[direction:rtl]")}>
      <LookStyle id="sella-story" css={SELLA_STORY_CSS} />
      <div className="t4m-st-panel">
        {heading && <h2 data-i18n-field="heading_i18n">{heading}</h2>}
        {story.lead && <p className="t4m-st-lead">{story.lead}</p>}
        {story.features.length > 0 && (
          <dl>
            {story.features.map((f) => (
              <div key={f.title + f.body}>
                <dt>{f.title}</dt>
                {f.body && <dd>{f.body}</dd>}
              </div>
            ))}
          </dl>
        )}
        <StoryExtras story={story} locale={locale} />
      </div>
    </section>
  );
}
