// =====================================================================
// FAQ items and titled panels — what is shown, and the answers
// =====================================================================
// faq_accordion and faq_contact_split show each question with its answer
// as the store gives it, and accordion_richtext each titled panel with its
// body: under a question or title the templates seed to ask for a service
// promise (how long delivery takes, the return policy, «الشحن») and left
// without an answer of the merchant's, the store answers from its own
// settings (shownAnswer); with nothing true to say, the item is not shown.
// The FAQ structured data a store page emits reads its questions here
// too, so the markup never describes an answer the page does not give.
// =====================================================================

import { resolveI18n, type I18nString, type LocaleCode } from "@scheniders/shared";
import { shownAnswer, type PromiseSettings, type ShownLine } from "@scheniders/shared/service-promises";

/** An FAQ item's text, as a section's props hold it. */
export interface FaqItemText {
  q_i18n?: I18nString;
  a_i18n?: I18nString;
}

export interface ShownFaqItem {
  /** The item's stored index: it names the fields inline editing writes
   *  back, so a question not shown leaves the others' fields as they are. */
  i: number;
  question: string;
  /** `own: false` for an answer the store writes from its settings: it is
   *  not the merchant's text, so it carries no field to edit in place. */
  answer: ShownLine;
}

/** An answer as the shop says it: one the store writes from its settings in
 *  the look's voice, the merchant's own as typed. */
const saidBy = (say: ((line: string) => string) | undefined, answer: ShownLine): ShownLine =>
  answer.own || !say ? answer : { ...answer, text: say(answer.text) };

/** The questions an FAQ section shows, each with its answer, in order. `say`:
 *  how the shop says the app's lines (`speaker`). */
export function shownFaqItems(
  items: readonly FaqItemText[],
  settings: PromiseSettings,
  locale: LocaleCode,
  say?: (line: string) => string,
): ShownFaqItem[] {
  return items.flatMap((item, i) => {
    const question = resolveI18n(item.q_i18n, locale);
    const answer = shownAnswer(question, resolveI18n(item.a_i18n, locale), settings, locale);
    return answer ? [{ i, question, answer: saidBy(say, answer) }] : [];
  });
}

/** A titled panel's text (accordion_richtext), as the props hold it. */
export interface PanelText {
  title_i18n?: I18nString;
  body_i18n?: I18nString;
}

export interface ShownPanel {
  /** The panel's stored index (see ShownFaqItem.i). */
  i: number;
  title: string;
  /** `own: false` for a body the store writes from its settings. */
  body: ShownLine;
}

/** The panels a titled accordion shows, each with its body, in order. */
export function shownPanels(
  items: readonly PanelText[],
  settings: PromiseSettings,
  locale: LocaleCode,
  say?: (line: string) => string,
): ShownPanel[] {
  return items.flatMap((item, i) => {
    const title = resolveI18n(item.title_i18n, locale);
    const body = shownAnswer(title, resolveI18n(item.body_i18n, locale), settings, locale);
    return body ? [{ i, title, body: saidBy(say, body) }] : [];
  });
}
