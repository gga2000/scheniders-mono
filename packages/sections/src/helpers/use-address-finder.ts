"use client";

// =====================================================================
// The address box, from what the shopper types to where it is
// =====================================================================
// One text, written like telling a driver. The governorate it names is read
// in the browser, so it shows on the weakest connection. When it names none,
// its area is asked of our Iraq places list as the shopper pauses. What is
// found goes into the form's own governorate, so its delivery fee and day
// follow the text.
//
// It never stands between a shopper and their order: an area that is in
// several governorates is asked about once, and when nothing is recognised or
// the list cannot be reached, the shopper picks from the 18 governorates.
// What they wrote is never changed. An address this phone remembers comes with
// its governorate, and is not read again until the shopper turns to the box.
// The box itself is address-box.tsx.
// =====================================================================

import { useCallback, useEffect, useRef, useState } from "react";
import type { AddressAnswer, AddressReading, FoundPlace } from "@scheniders/shared/address-text";
import { resolveGovernorate, type GovernorateCode } from "@scheniders/shared/governorates";

/** The reader arrives when a shopper turns to the box, not with the page. */
type Reader = typeof import("@scheniders/shared/address-text");
type Places = readonly FoundPlace[];

/** apps/storefront/app/api/address/find */
const FIND_ENDPOINT = "/api/address/find";
/** A shopper who stopped typing this long finished a word. */
const PAUSE_MS = 500;
/** Longer than this and the list of governorates is quicker. */
const PATIENCE_MS = 6_000;

export type AddressShown =
  /** Nothing to say: nothing is typed, or not enough of it yet. */
  | { state: "quiet" }
  /** The shopper is done typing and the places list has not answered yet. */
  | { state: "looking" }
  | Extract<AddressAnswer, { state: "found" }>
  /** The area is in several governorates. */
  | Extract<AddressAnswer, { state: "ask" }>
  /** The shopper picks from the whole list. */
  | { state: "list" };

export interface SettledAddress {
  /** "" when only the shopper can say: the box is asking them. */
  governorate: GovernorateCode | "";
  /** Whether it says more than a governorate: a driver cannot find «بغداد». */
  tellsMore: boolean;
}

export interface AddressFinder {
  shown: AddressShown;
  /** Only the shopper can say the governorate, and the box is asking them. */
  asks: boolean;
  /** The shopper turned to the box, or wrote in it. */
  wake: () => void;
  /** The shopper left the box. */
  leave: () => void;
  /** The shopper picked the governorate by hand. */
  pick: (code: GovernorateCode) => void;
  /** Where the text is, now: for the order button, which does not wait for a pause. */
  settle: () => Promise<SettledAddress>;
}

interface Picked {
  code: GovernorateCode;
  /** What was written then: another governorate named since wins over the pick. */
  text: string;
}

interface Asking {
  reading: AddressReading;
  /** The lookup's body, also its key; null when there is nothing to ask. */
  query: string | null;
}

function askingOf(reader: Reader, text: string, picked: Picked | null): Asking {
  const own = reader.readAddress(text);
  const said = own.governorate;
  const held = picked && picked.code !== said && reader.readAddress(picked.text).governorate === said ? picked.code : null;
  const reading = held ? { ...own, governorate: held, governorateName: resolveGovernorate(held)?.name ?? "", maybe: null } : own;
  const { where, street, governorate } = reading;
  return { reading, query: where && !governorate ? JSON.stringify({ where, street }) : null };
}

/** One shopper's text grows and shrinks at its end: what was found in the shorter text is still in the longer one. */
const goesOn = (before: string, now: string) => now.startsWith(before) || before.startsWith(now);

function isPlace(v: unknown): v is FoundPlace {
  return typeof v === "object" && v !== null && "governorate_code" in v && typeof v.governorate_code === "string";
}

/** Null when the list did not answer. */
async function findPlaces(query: string): Promise<Places | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PATIENCE_MS);
  try {
    const res = await fetch(FIND_ENDPOINT, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: query,
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const body: unknown = await res.json();
    if (typeof body !== "object" || body === null || !("places" in body) || !Array.isArray(body.places)) return null;
    return body.places.filter(isPlace);
  } catch (error: unknown) {
    // Offline or too slow: the shopper gets the list of governorates instead.
    console.warn("[address-box] the places list did not answer", error);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export function useAddressFinder({ text, governorate, setGovernorate }: {
  text: string;
  /** The form's own governorate, "" when it has none. */
  governorate: string;
  setGovernorate: (code: GovernorateCode | "") => void;
}): AddressFinder {
  const [reader, setReader] = useState<Reader | "failed" | null>(null);
  const [answers, setAnswers] = useState<Readonly<Partial<Record<string, Places | null>>>>({});
  const [last, setLast] = useState<{ where: string; places: Places } | null>(null);
  const [picked, setPicked] = useState<Picked | null>(null);
  const [awake, setAwake] = useState(false);
  const [left, setLeft] = useState(false);
  // What was written at the last pause: the card's words do not change with every letter.
  const [rested, setRested] = useState("");
  // What this box put in the form. Any other governorate there came from
  // elsewhere (the shopper's last order, a draft): it settles an area that is
  // in several governorates, and it comes back when the text is wiped.
  const [put, setPut] = useState<string | null>(null);
  const [known, setKnown] = useState<GovernorateCode | null>(null);
  const waiting = useRef(new Map<string, Promise<Places | null>>());

  const typed = text.trim() !== "";
  const outside = governorate === put ? null : (resolveGovernorate(governorate)?.code ?? null);
  if (outside && outside !== known) setKnown(outside);
  // The form was emptied for somebody else.
  if (known && governorate === "" && put !== "") setKnown(null);
  const remembered = typed && !awake ? outside : null;
  // Another address starts from nothing.
  if (!typed && (picked || left)) {
    setPicked(null);
    setLeft(false);
  }

  const load = useCallback(async (): Promise<Reader | null> => {
    try {
      const loaded = await import("@scheniders/shared/address-text");
      setReader(loaded);
      return loaded;
    } catch (error: unknown) {
      console.warn("[address-box] the reader did not load", error);
      setReader("failed");
      return null;
    }
  }, []);

  const ask = useCallback((query: string, where: string): Promise<Places | null> => {
    const asked = waiting.current.get(query);
    if (asked) return asked;
    const answer = findPlaces(query).then((places) => {
      waiting.current.delete(query);
      setAnswers((held) => ({ ...held, [query]: places }));
      if (places) setLast({ where, places });
      return places;
    });
    waiting.current.set(query, answer);
    return answer;
  }, []);

  const asking = typed && !remembered && reader && reader !== "failed" ? askingOf(reader, text, picked) : null;
  const query = asking?.query ?? null;
  const where = asking?.reading.where ?? "";
  const places = query === null ? [] : answers[query];
  const unreachable = reader === "failed" || places === null;

  let answer: AddressAnswer | null = null;
  if (asking && reader && reader !== "failed") {
    const before = last && goesOn(last.where, where) ? last.places : null;
    if (asking.reading.governorate) {
      const { where: area, street, landmark } = reader.readAddress(goesOn(rested, text) ? rested : "");
      answer = reader.settleAddress({ ...asking.reading, where: area, street, landmark }, [], known);
    } else if (places !== undefined) answer = reader.settleAddress(asking.reading, places ?? [], known);
    // Asked and not answered yet: what was found so far.
    else if (before || known) answer = reader.settleAddress(asking.reading, before ?? [], known);
  } else if (typed) {
    // Not read, or not yet: only what somebody chose.
    const sure = picked?.code ?? (reader === "failed" ? remembered : known);
    if (sure) answer = { state: "found", governorate: sure, governorateName: resolveGovernorate(sure)?.name ?? "", place: null, landmark: null };
  }

  const unread = typed && !remembered && !reader;
  useEffect(() => {
    if (unread) void load();
  }, [unread, load]);

  const unanswered = query !== null && places === undefined;
  useEffect(() => {
    if (!typed) return;
    const timer = window.setTimeout(() => {
      setRested(text);
      if (unanswered && query !== null) void ask(query, where);
    }, PAUSE_MS);
    return () => window.clearTimeout(timer);
  }, [typed, text, unanswered, query, where, ask]);

  // Null: the form keeps what it has.
  let settled: GovernorateCode | "" | null = null;
  if (!typed) settled = put !== null && governorate === put ? (known ?? "") : null;
  else if (answer) settled = answer.state === "found" ? answer.governorate : "";
  useEffect(() => {
    if (settled === null || settled === governorate) return;
    setPut(settled);
    setGovernorate(settled);
  }, [settled, governorate, setGovernorate]);

  let shown: AddressShown = { state: "quiet" };
  if (answer?.state === "found" || (answer?.state === "ask" && answer.options.length > 0)) shown = answer;
  else if (typed && (unreachable || (left && answer))) shown = { state: "list" };
  else if (typed && left) shown = { state: "looking" };

  return {
    shown,
    asks: shown.state === "ask" || shown.state === "list",
    wake: () => {
      setAwake(true);
      if (!reader || reader === "failed") void load();
    },
    leave: () => {
      if (!typed) return;
      setLeft(true);
      setRested(text);
      // Also once more for an address the list did not answer about.
      if (query !== null && !places) void ask(query, where);
    },
    pick: (code) => {
      setPicked({ code, text });
      setPut(code);
      setGovernorate(code);
    },
    settle: async () => {
      if (remembered) return { governorate: remembered, tellsMore: true };
      setLeft(true);
      const loaded = await load();
      if (!loaded) return { governorate: resolveGovernorate(governorate)?.code ?? "", tellsMore: typed };
      const now = askingOf(loaded, text, picked);
      let sure = now.reading.governorate;
      // Written or picked, no place changes it: the order does not wait for the list.
      if (!sure) {
        const found = now.query === null ? [] : (answers[now.query] ?? (await ask(now.query, now.reading.where)) ?? []);
        const answered = loaded.settleAddress(now.reading, found, known);
        if (answered.state === "found") sure = answered.governorate;
      }
      if (sure && sure !== governorate) {
        // At once: the button's total counts this delivery while the order is on its way.
        setPut(sure);
        setGovernorate(sure);
      }
      return { governorate: sure ?? "", tellsMore: now.reading.tellsMore };
    },
  };
}
