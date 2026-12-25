// =====================================================================
// Section — minute_story
// =====================================================================
// The hour split into sixty comes from Babylon. A clay tablet shows the
// time in Baghdad right now the way its scribes pressed it: one wedge for
// each unit, a corner for each ten. It changes with the minute.
// =====================================================================

import { z } from "zod";
import { resolveI18n } from "@scheniders/shared";
import { i18nStringOptional, i18nStringSchema } from "../../../_schema";
import { registerSection } from "../../../_registry";
import type { SectionDefinition, SectionRenderContext } from "../../../_types";
import { readsRtl } from "../../../helpers/reading";
import { cn } from "../../../helpers/utils";
import { wayOf } from "../hero";
import { Scene, photosOf } from "../scene";
import { StageStyle } from "../stage";
import { ClayClock } from "./clay.lazy";

const photo = photosOf("t5_dial");

const CSS = `
.bk-ms{--ground:#0b3527;--ink:#f3efe2;--size:clamp(44px,14cqw,62px);--size-wide:min(6cqw,14cqh);--mark:min(10.4cqw,5.2cqh);--w:max(100cqw,56.15cqh);--h:calc(var(--w)*1.781)}
.bk-ms-clay{position:absolute;z-index:1;left:50%;top:calc(50% + var(--h)*.026);translate:-50% -50%;display:grid;justify-items:center;gap:calc(var(--mark)*.55)}
.bk-ms-number{display:flex;align-items:center;gap:calc(var(--mark)*.2);height:calc(var(--mark)*2.15)}
.bk-ms-number img{display:block;animation:bk-ms-press .5s cubic-bezier(.2,.9,.3,1) backwards}
.bk-ms-tens{display:grid}
.bk-ms-tens img{width:var(--mark)}
.bk-ms-ones{display:grid;gap:calc(var(--mark)*.08)}
.bk-ms-ones>div{display:flex;justify-content:center;gap:calc(var(--mark)*.05)}
.bk-ms-ones img{width:calc(var(--mark)*.56);height:calc(var(--mark)*2.1)}
.bk-ms-ones[data-rows="2"] img{height:calc(var(--mark)*1.14)}
.bk-ms-ones[data-rows="3"] img{width:calc(var(--mark)*.48);height:calc(var(--mark)*.74)}
@keyframes bk-ms-press{from{opacity:0;transform:scale(1.5) translate(-6%,-10%)}}
.bk-ms-ui{position:absolute;inset:0;z-index:1;display:flex;flex-direction:column;justify-content:space-between;padding:min(38px,6cqh) 20px 26px}
.bk-ms-ui p{margin:0;color:#0b3527;font-size:16px;font-weight:600;line-height:1.7;max-width:30ch}
.bk-ms-time{position:absolute;z-index:1;left:20px;top:min(48px,7cqh);font-size:20px;font-weight:600;direction:ltr;font-variant-numeric:tabular-nums}
@media (max-width:759px){
.bk-ms .bk-s5-title::before{content:"";float:inline-end;width:64px;height:1em}
.bk-ms[data-ltr] .bk-ms-time{left:auto;right:20px}
}
@media (min-width:760px){
.bk-ms{--w:max(100cqw,178.1cqh);--mark:min(3.8cqw,8cqh)}
.bk-ms-clay{left:calc(50% + var(--w)*.207);top:calc(50% - var(--w)*.5614*.03)}
.bk-ms-ui{inset:0 auto 0 5cqw;width:36cqw;justify-content:center;gap:max(18px,3cqh);padding:0}
.bk-ms-ui p{color:#f3efe2;font-size:18px;font-weight:500}
.bk-ms-time{left:5cqw;top:auto;bottom:8cqh;font-size:26px;color:#0b3527}
}
@media (prefers-reduced-motion:reduce){.bk-ms-number img{animation:none}}
`;

const schema = z.object({
  heading_i18n: i18nStringSchema,
  body_i18n: i18nStringOptional,
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { ar: "هسه بالبابلي", en: "Now, in Babylonian", ku: "ئێستا بە بابلی" },
  body_i18n: {
    ar: "تقسيم الساعة على ستين طلع من بابل.",
    en: "Splitting the hour into sixty began in Babylon.",
    ku: "دابەشکردنی کاتژمێر بۆ شەست لە بابلەوە هات.",
  },
};

function MinuteStoryRender({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const locale = ctx.runtime.locale;
  const rtl = readsRtl(locale);
  const body = resolveI18n(props.body_i18n, locale);
  return (
    <section className="bk-s5 bk-ms" data-ltr={rtl ? undefined : ""}>
      <StageStyle />
      <style href="bk-minute-story" precedence="bk-sections">
        {CSS}
      </style>
      <Scene tall={photo("clay")} wide={photo("clay-wide")} vw={[115, 100]} />
      <ClayClock one={photo("mark-one")} ten={photo("mark-ten")} />
      <div className={cn("bk-ms-ui", wayOf(rtl))}>
        <h2 className="bk-s5-title" data-i18n-field="heading_i18n">
          {resolveI18n(props.heading_i18n, locale)}
        </h2>
        {body && <p data-i18n-field="body_i18n">{body}</p>}
      </div>
    </section>
  );
}

const definition: SectionDefinition<Props> = {
  type: "minute_story",
  category: "content",
  name: { en: "The time in Babylonian", ar: "الوقت بالبابلي" },
  description: {
    en: "A clay tablet that shows the time in Baghdad right now in cuneiform, the way Babylon wrote it.",
    ar: "لوح طين يبيّن الوقت ببغداد هسه بالخط المسماري، مثل ما كتبته بابل.",
  },
  thumbnail: "/sections/minute_story.svg",
  valid_on: ["home", "about"],
  schema,
  defaultProps,
  render: MinuteStoryRender,
};

registerSection(definition);
export default definition;
