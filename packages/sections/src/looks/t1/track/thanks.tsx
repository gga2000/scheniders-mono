// What the sport look adds to the thank-you page: the goal, with the sheet its
// parts are painted by (`goal.css.ts`). Where it stands is in `thanks.css.ts`.

import type { LocaleCode } from "@scheniders/shared";
import { TrackStyle } from "./skin";
import { ThanksGoal } from "./thanks_goal.lazy";

export function TrackThanks({ locale }: { locale: LocaleCode }) {
  return (
    <>
      <TrackStyle />
      <ThanksGoal locale={locale} />
    </>
  );
}
