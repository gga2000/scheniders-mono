import { readsRtl } from "../../../helpers/reading";
import { cn } from "../../../helpers/utils";
import { LookStyle } from "../shell/look-style";
import { StoryExtras } from "../shell/story-extras";
import type { StoryProps } from "../shell/story-types";
import { DAFTAR_STORY_CSS } from "./story.styles";

/** What the shop wrote, on a white page with its corner folded: the opening
 *  line large, the rest under it. */
export function DaftarStory({ story, heading, locale }: StoryProps) {
  return (
    <section className={cn("t4n-st", readsRtl(locale) && "[direction:rtl]")}>
      <LookStyle id="daftar-story" css={DAFTAR_STORY_CSS} />
      <div className="t4n-st-in">
        {heading && <h2 data-i18n-field="heading_i18n">{heading}</h2>}
        {story.lead && <p className="t4n-st-lead">{story.lead}</p>}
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
