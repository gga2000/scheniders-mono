/*
 * The words for an answer that never came back: the request may have reached
 * the server, so the step may have been done. Plain text with no browser code,
 * so routes can answer with the same words the console's sender uses.
 */

import type { ConsoleLang } from "./console-lang";

/**
 * The lost-answer words for a step whose result shows in `where` ("the shop",
 * "the notice bar"); in Arabic, `where` is written in Arabic by the caller.
 */
export const answerLostWords = (where: string, lang: ConsoleLang = "en") =>
  lang === "ar"
    ? `ما رجع جواب، فيمكن انسوّت. شوف ${where} قبل ما تعيد.`
    : `No answer came back, so this may have been done. Check ${where} before trying again.`;

/**
 * What staff read when no answer came back: the request reached the network
 * but the server's words did not come back (the connection dropped, or a
 * gateway answered 502 or 504 with no words). The step may have been done, so
 * "Something went wrong." would invite a second one (round 20).
 */
export const ANSWER_LOST = answerLostWords("the shop");
/** ANSWER_LOST in Arabic, for the pages that offer it. */
export const ANSWER_LOST_AR = "ما رجع جواب، فيمكن انسوّت. شوف المتجر قبل ما تعيد.";
/** The same, for a step on many shops at once. */
export const ANSWER_LOST_SHOPS = answerLostWords("the shops");
/** ANSWER_LOST_SHOPS on the Merchants page in Arabic. */
export const ANSWER_LOST_SHOPS_AR = "ما رجع جواب، فيمكن انسوّت. شوف المتاجر قبل ما تعيد.";

/**
 * The same, for a save that carries its ask's id (hooks/use-ask-ids.ts): the
 * route answers a repeat with the first save, so pressing again is safe.
 */
export const SAVED_ONCE_UNSURE =
  "No answer came back, so this may have been saved. Pressing again with the same words saves it once at most.";
/** SAVED_ONCE_UNSURE in Arabic, for the pages that offer it. */
export const SAVED_ONCE_UNSURE_AR = "ما رجع جواب، فيمكن انحفظ. إذا دست مرة ثانية بنفس الكلام ينحفظ مرة وحدة بس.";

/** No answer came back, so the step may have been done: never say it was not. */
export class AnswerLost extends Error {
  constructor(message: string = ANSWER_LOST) {
    super(message);
    this.name = "AnswerLost";
  }
}
