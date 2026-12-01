// =====================================================================
// Promise fields — the fields a section reads by the shop's settings
// =====================================================================
// Some of a section's text is not shown as written: the store decides it
// from its settings at render (@scheniders/shared/service-promises). A
// door-check line shows only while the door check is on, the delivery-time
// label says the shop's delivery time, a delivery or returns question left
// without an answer is answered from the settings. Each section names
// those fields (SectionDefinition.promiseFields), by the same rule its
// render applies, so the editor can tell the merchant, under the field,
// what the store does with what it holds (promiseNote).
// =====================================================================

import {
  isDeliveryTimeLabel,
  isDoorCheckText,
  promiseTopic,
  type PromiseTopic,
} from "@scheniders/shared/service-promises";

/** How a section reads one of its fields, by the render rule it applies. */
export type PromiseField =
  /** A door-check slot (doorCheckSlot): empty or a seeded line only while
   *  the door check is on, the merchant's own line as written. */
  | { kind: "door_check_slot" }
  /** A pill, badge, chip or message label (shownLabel). */
  | { kind: "label" }
  /** A card title (shownPromiseItem): a door-check title only while on. */
  | { kind: "card_title" }
  /** A card body (shownPromiseItem): under the delivery-time title, left
   *  empty, the store's delivery time. `title` names the sibling field. */
  | { kind: "card_body"; title: string }
  /** An answer or panel body (shownAnswer): under a seeded delivery or
   *  returns question left empty, written from the settings. `question`
   *  names the sibling field holding the question or title. */
  | { kind: "answer"; question: string }
  /** A tab body (topicAnswer) whose promise is set by the tab's `key`
   *  sibling (`topics`). */
  | { kind: "topic_body"; key: string; topics: Readonly<Record<string, PromiseTopic>> }
  /** The merchant's own delivery time; left empty, the store's. */
  | { kind: "own_delivery_time" }
  /** Hours shown only when the settings carry no delivery time. */
  | { kind: "fallback_hours" };

/** What the editor tells the merchant under a field, by what it holds. */
export type PromiseNote =
  /** A door-check slot: the ready-made line only while the door check is
   *  on, the merchant's own words as written. */
  | "door_check_slot"
  /** A ready-made door-check line: shown only while the door check is on. */
  | "door_check"
  /** The delivery-time label: the store's delivery time in its place,
   *  nothing until one is set. */
  | "delivery_time"
  /** A card under the delivery-time title, its body left empty: the
   *  store's delivery time, the card hidden until one is set. */
  | "delivery_time_card"
  /** Answered from the store's delivery time; the question hidden until
   *  one is set. */
  | "answer_delivery_time"
  /** The delivery time when one is set, and where the fee shows. */
  | "answer_delivery"
  /** The return window when one is set, else how a problem is sorted out,
   *  or, with no way to reach the shop, when an order can be changed or
   *  cancelled (returnsLine). */
  | "answer_returns"
  /** Left empty, the store's delivery time; nothing until one is set. */
  | "own_delivery_time"
  /** The delivery time in the settings shows in its place when set. */
  | "fallback_hours";

/** The promise a pdp_info_tabs tab's body says, by the tab's key. */
export const INFO_TAB_TOPICS: Readonly<Record<string, PromiseTopic>> = { shipping: "delivery", returns: "returns" };

const ANSWER_NOTE: Readonly<Record<PromiseTopic, PromiseNote>> = {
  delivery_time: "answer_delivery_time",
  delivery: "answer_delivery",
  returns: "answer_returns",
};

/** The texts a stored field holds, one per language. */
function textsOf(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (typeof value !== "object" || value === null || Array.isArray(value)) return [];
  return Object.values(value).filter((text): text is string => typeof text === "string");
}

function isEmpty(value: unknown): boolean {
  return textsOf(value).every((text) => !text.trim());
}

function holds(value: unknown, test: (text: string) => boolean): boolean {
  return textsOf(value).some(test);
}

function topicOf(value: unknown): PromiseTopic | null {
  for (const text of textsOf(value)) {
    const topic = promiseTopic(text);
    if (topic) return topic;
  }
  return null;
}

/**
 * What the store does with a promise field's value, for the editor to say
 * under it; null when it shows the value as written. `siblings` are the
 * other fields of the same item (the question above an answer). A text
 * counts in any of its languages, as each language is decided on its own.
 */
export function promiseNote(
  field: PromiseField,
  value: unknown,
  siblings: Readonly<Record<string, unknown>> | undefined,
): PromiseNote | null {
  switch (field.kind) {
    case "door_check_slot":
      return "door_check_slot";
    case "label":
      if (holds(value, isDoorCheckText)) return "door_check";
      return holds(value, isDeliveryTimeLabel) ? "delivery_time" : null;
    case "card_title":
      return holds(value, isDoorCheckText) ? "door_check" : null;
    case "card_body":
      return isEmpty(value) && holds(siblings?.[field.title], isDeliveryTimeLabel) ? "delivery_time_card" : null;
    case "answer": {
      const topic = isEmpty(value) ? topicOf(siblings?.[field.question]) : null;
      return topic ? ANSWER_NOTE[topic] : null;
    }
    case "topic_body": {
      const key = siblings?.[field.key];
      const topic = isEmpty(value) && typeof key === "string" ? field.topics[key] : undefined;
      return topic ? ANSWER_NOTE[topic] : null;
    }
    case "own_delivery_time":
      return isEmpty(value) ? "own_delivery_time" : null;
    case "fallback_hours":
      return "fallback_hours";
  }
}

/**
 * The key a field has in `promiseFields`: its path in the section's props,
 * each list written as `[]` after its name (`pills[].label_i18n`, a list
 * entry `messages_i18n[]`).
 */
export function promiseFieldKey(path: readonly (string | number)[]): string {
  return path.reduce<string>((key, part) => {
    if (typeof part === "number" || part === "[]") return `${key}[]`;
    return key ? `${key}.${part}` : part;
  }, "");
}
