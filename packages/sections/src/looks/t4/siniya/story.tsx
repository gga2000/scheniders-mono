import { readsRtl } from "../../../helpers/reading";
import { cn } from "../../../helpers/utils";
import { LookStyle } from "../shell/look-style";
import { Photo } from "../shell/photo";
import { StoryExtras } from "../shell/story-extras";
import type { StoryProps } from "../shell/story-types";
import { DoilyTitle } from "./doily-title";
import { SINIYA_STORY_CSS } from "./story.styles";

/** A pour of syrup with the shop's words in it, and each detail on its own
 *  paper. */
export function SiniyaStory({ story, heading, locale }: StoryProps) {
  return (
    <section className={cn("t4s-st", readsRtl(locale) && "[direction:rtl]")}>
      <LookStyle id="siniya-story" css={SINIYA_STORY_CSS} />
      <div className="t4s-st-in">
        {heading && <h2 data-i18n-field="heading_i18n">{heading}</h2>}
        {story.lead && <p className="t4s-st-lead">{story.lead}</p>}
        {story.features.length > 0 && (
          <ul>
            {story.features.map((f) => (
              <li key={f.title + f.body}>
                {f.image && (
                  <span className="t4s-st-disc">
                    <Photo src={f.image} alt="" sizes="180px" />
                  </span>
                )}
                {f.title && (f.image ? <b>{f.title}</b> : <DoilyTitle title={f.title} />)}
                {f.body && <p>{f.body}</p>}
              </li>
            ))}
          </ul>
        )}
        <StoryExtras story={story} locale={locale} />
      </div>
    </section>
  );
}
