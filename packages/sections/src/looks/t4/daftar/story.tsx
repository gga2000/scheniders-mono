import { readsRtl } from "../../../helpers/reading";
import { cn } from "../../../helpers/utils";
import { LookStyle } from "../shell/look-style";
import { StoryExtras } from "../shell/story-extras";
import type { StoryProps } from "../shell/story-types";
import { DAFTAR_STORY_CSS } from "./story.styles";

/** A page about the thing: the words on the lines beside the red margin,
 *  the details on notes stuck to the page. */
export function DaftarStory({ story, heading, locale }: StoryProps) {
  return (
    <section className={cn("t4n-st", readsRtl(locale) && "[direction:rtl]")}>
      <LookStyle id="daftar-story" css={DAFTAR_STORY_CSS} />
      <div className="t4n-st-in">
        <div>
          {heading && <h2 data-i18n-field="heading_i18n">{heading}</h2>}
          {story.lead && <p className="t4n-st-lead">{story.lead}</p>}
          <StoryExtras story={story} locale={locale} />
        </div>
        {story.features.length > 0 && (
          <ul>
            {story.features.map((f) => (
              <li key={f.title + f.body}>
                <span className="t4n-tape" aria-hidden="true" />
                <b>{f.title}</b>
                {f.body && <span>{f.body}</span>}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
