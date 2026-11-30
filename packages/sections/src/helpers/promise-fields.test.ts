// =====================================================================
// Promise fields — what the editor says under a field the store reads by
// the shop's settings, and that every section declaring them names its
// real fields
// =====================================================================

import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import type { z } from "zod";
import {
  DELIVERY_TIME_LABEL,
  DOOR_CHECK_LABELS,
  DOOR_CHECK_LINE,
  DOOR_CHECK_SLOT_LINES,
} from "@scheniders/shared/service-promises";
import { listSections } from "../index";
import { INFO_TAB_TOPICS, promiseFieldKey, promiseNote, type PromiseField } from "./promise-fields";

const LABEL: PromiseField = { kind: "label" };
const CARD_TITLE: PromiseField = { kind: "card_title" };
const CARD_BODY: PromiseField = { kind: "card_body", title: "title_i18n" };
const ANSWER: PromiseField = { kind: "answer", question: "q_i18n" };
const TAB_BODY: PromiseField = { kind: "topic_body", key: "key", topics: INFO_TAB_TOPICS };

describe("promiseFieldKey", () => {
  it("writes a field's path in the props, each list as [] after its name", () => {
    expect(promiseFieldKey(["inspection_text_i18n"])).toBe("inspection_text_i18n");
    expect(promiseFieldKey(["pills", "[]", "label_i18n"])).toBe("pills[].label_i18n");
    expect(promiseFieldKey(["messages_i18n", "[]"])).toBe("messages_i18n[]");
    expect(promiseFieldKey(["items", 2, "a_i18n"])).toBe("items[].a_i18n");
  });
});

describe("promiseNote", () => {
  it("a door-check slot always says the ready-made line follows the door check", () => {
    const slot: PromiseField = { kind: "door_check_slot" };
    expect(promiseNote(slot, undefined, undefined)).toBe("door_check_slot");
    expect(promiseNote(slot, { ar: DOOR_CHECK_SLOT_LINES[0]?.ar }, undefined)).toBe("door_check_slot");
    expect(promiseNote(slot, { ar: "نتصل بيك قبل ما نشحن" }, undefined)).toBe("door_check_slot");
  });

  it("a label is a door-check line in any language the templates seed it in", () => {
    for (const label of [...DOOR_CHECK_LABELS, ...DOOR_CHECK_SLOT_LINES, DOOR_CHECK_LINE]) {
      for (const text of Object.values(label)) {
        expect(promiseNote(LABEL, { ar: text }, undefined), text).toBe("door_check");
        expect(promiseNote(LABEL, { en: "Our own words", ar: text }, undefined), text).toBe("door_check");
      }
    }
  });

  it("the delivery-time label stands for the store's delivery time; any other label is as written", () => {
    expect(promiseNote(LABEL, DELIVERY_TIME_LABEL, undefined)).toBe("delivery_time");
    expect(promiseNote(LABEL, { en: DELIVERY_TIME_LABEL.en }, undefined)).toBe("delivery_time");
    expect(promiseNote(LABEL, { ar: "منتجات أصلية", en: "Genuine products" }, undefined)).toBeNull();
    expect(promiseNote(LABEL, { ar: "" }, undefined)).toBeNull();
    expect(promiseNote(LABEL, undefined, undefined)).toBeNull();
  });

  it("a card title follows the door check; the delivery time is said in the card's body", () => {
    expect(promiseNote(CARD_TITLE, DOOR_CHECK_LABELS[0], undefined)).toBe("door_check");
    expect(promiseNote(CARD_TITLE, DELIVERY_TIME_LABEL, undefined)).toBeNull();
    expect(promiseNote(CARD_BODY, {}, { title_i18n: DELIVERY_TIME_LABEL })).toBe("delivery_time_card");
    expect(promiseNote(CARD_BODY, { ar: " " }, { title_i18n: DELIVERY_TIME_LABEL })).toBe("delivery_time_card");
    expect(promiseNote(CARD_BODY, { ar: "نوصل لباب البيت" }, { title_i18n: DELIVERY_TIME_LABEL })).toBeNull();
    expect(promiseNote(CARD_BODY, {}, { title_i18n: { ar: "منتجات أصلية" } })).toBeNull();
  });

  it("an answer left empty under a delivery or returns question is written from the settings", () => {
    expect(promiseNote(ANSWER, {}, { q_i18n: { ar: "شكد يطول التوصيل؟" } })).toBe("answer_delivery_time");
    expect(promiseNote(ANSWER, undefined, { q_i18n: { en: "When will my order arrive?" } })).toBe("answer_delivery_time");
    expect(promiseNote(ANSWER, {}, { q_i18n: { ar: "الإرجاع", en: "Returns" } })).toBe("answer_returns");
    const panel: PromiseField = { kind: "answer", question: "title_i18n" };
    expect(promiseNote(panel, {}, { title_i18n: { ar: "التوصيل", en: "Delivery" } })).toBe("answer_delivery");
  });

  it("the merchant's own answer, or any answer under their own question, is as written", () => {
    expect(promiseNote(ANSWER, { ar: "خلال يومين" }, { q_i18n: { ar: "شكد يطول التوصيل؟" } })).toBeNull();
    expect(promiseNote(ANSWER, {}, { q_i18n: { ar: "عندكم فرع بالكرادة؟" } })).toBeNull();
    expect(promiseNote(ANSWER, {}, undefined)).toBeNull();
  });

  it("a tab's body follows its key", () => {
    expect(promiseNote(TAB_BODY, undefined, { key: "shipping" })).toBe("answer_delivery");
    expect(promiseNote(TAB_BODY, undefined, { key: "returns" })).toBe("answer_returns");
    expect(promiseNote(TAB_BODY, undefined, { key: "specs" })).toBeNull();
    expect(promiseNote(TAB_BODY, { ar: "نرجّع خلال أسبوع" }, { key: "returns" })).toBeNull();
  });

  it("the merchant's own delivery time is theirs; left empty it is the store's", () => {
    const own: PromiseField = { kind: "own_delivery_time" };
    expect(promiseNote(own, undefined, undefined)).toBe("own_delivery_time");
    expect(promiseNote(own, { ar: "خلال يومين" }, undefined)).toBeNull();
    expect(promiseNote({ kind: "fallback_hours" }, 24, undefined)).toBe("fallback_hours");
  });
});

/** The schema under `.optional()`, `.default()`, `.catch()` and the like. */
function unwrapped(schema: z.ZodType<unknown>): z.ZodType<unknown> {
  let current = schema;
  for (let i = 0; i < 8; i++) {
    const def = current._def as { innerType?: z.ZodType<unknown> };
    if (!def.innerType) break;
    current = def.innerType;
  }
  return current;
}

/** The object schema a promise field's path ends in, and the field's own
 *  schema there; null when the path names no field of the section. */
function walk(schema: z.ZodType<unknown>, key: string): { parent: z.ZodType<unknown>; field: z.ZodType<unknown> } | null {
  const parts = key.replace(/\[\]/g, ".[]").split(".");
  let parent = unwrapped(schema);
  let current = parent;
  for (const part of parts) {
    const node = unwrapped(current);
    const def = node._def as { type?: string; element?: z.ZodType<unknown>; shape?: Record<string, z.ZodType<unknown>> };
    if (part === "[]") {
      if (def.type !== "array" || !def.element) return null;
      current = def.element;
      continue;
    }
    const shape = def.type === "object" ? def.shape : undefined;
    const next = shape?.[part];
    if (!next) return null;
    parent = node;
    current = next;
  }
  return { parent, field: current };
}

describe("every section's promise fields", () => {
  const declared = listSections().filter((def) => def.promiseFields);

  it("are declared by the sections whose render decides text by the settings", () => {
    const RULES = /\b(?:shownLabel|doorCheckSlot|shownPromiseItem|shownFaqItems|shownPanels|topicAnswer)\(/;
    const missing = listSections()
      .filter((def) => {
        const sources = [`../${def.type}.tsx`, `../${def.type}.client.tsx`]
          .map((path) => new URL(path, import.meta.url))
          .filter((url) => existsSync(url))
          .map((url) => readFileSync(url, "utf8"));
        return sources.some((src) => RULES.test(src)) && !def.promiseFields;
      })
      .map((def) => def.type);
    expect(missing).toEqual([]);
    expect(declared.length).toBeGreaterThan(0);
  });

  it("name fields of the section, and siblings of the same item", () => {
    for (const def of declared) {
      for (const [key, field] of Object.entries(def.promiseFields ?? {})) {
        const hit = walk(def.schema, key);
        expect(hit, `${def.type}: ${key}`).not.toBeNull();
        const sibling = field.kind === "card_body" ? field.title : field.kind === "answer" ? field.question : field.kind === "topic_body" ? field.key : null;
        if (sibling === null || !hit) continue;
        const shape = (unwrapped(hit.parent)._def as { shape?: Record<string, unknown> }).shape;
        expect(shape?.[sibling], `${def.type}: ${key} reads ${sibling}`).toBeDefined();
      }
    }
  });
});
