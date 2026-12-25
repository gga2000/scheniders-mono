import { readsRtl } from "../../../helpers/reading";
import { cn } from "../../../helpers/utils";
import { LookStyle } from "../shell/look-style";
import { Photo } from "../shell/photo";
import { StoryExtras } from "../shell/story-extras";
import type { StoryProps } from "../shell/story-types";
import { DAR_STORY_CSS } from "./story.styles";

/** The next wall along: the shop's words written straight on it, large and
 *  thin, and each detail on its own rule beneath. */
export function DarStory({ story, heading, locale }: StoryProps) {
  return (
    <section className={cn("t4d-st", readsRtl(locale) && "[direction:rtl]")}>
      <LookStyle id="dar-story" css={DAR_STORY_CSS} />
      {heading && <h2 data-i18n-field="heading_i18n">{heading}</h2>}
      {story.lead && <p className="t4d-st-lead">{story.lead}</p>}
      <div className="t4d-st-side">
        {story.features.length > 0 && (
          <ul>
            {story.features.map((f) => (
              <li key={f.title + f.body}>
                {f.image && (
                  <span className="t4d-st-shot">
                    <Photo src={f.image} alt="" sizes="(max-width: 899px) 100vw, 40vw" />
                  </span>
                )}
                <b>{f.title}</b>
                {f.body && <span>{f.body}</span>}
              </li>
            ))}
          </ul>
        )}
        <StoryExtras story={story} locale={locale} />
      </div>
    </section>
  );
}
