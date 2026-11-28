// =====================================================================
// scroll_story — which step is on stage
// =====================================================================
// Pure, so the pinned story's only moving part is testable without a
// browser. The section is `count` screens tall and its stage sticks to
// the top; the shopper has scrolled `travelled` px of the `travel` px the
// stage can move. Each step owns an equal slice of that travel.
// =====================================================================

/** Steps the section shows at most: four screens of story is already long. */
export const MAX_STORY_STEPS = 4;

/** Fraction (0..1) of the pinned travel the shopper has scrolled through. */
export function storyProgress(sectionTop: number, sectionHeight: number, viewportHeight: number): number {
  const travel = sectionHeight - viewportHeight;
  if (!(travel > 0)) return 0;
  const travelled = -sectionTop;
  if (travelled <= 0) return 0;
  if (travelled >= travel) return 1;
  return travelled / travel;
}

/** Index of the step on stage for a progress fraction. The last step keeps
 *  the stage once its slice starts, so it stays on until the section leaves. */
export function storyStep(progress: number, count: number): number {
  if (count <= 1 || !(progress > 0)) return 0;
  return Math.min(count - 1, Math.floor(progress * count));
}
