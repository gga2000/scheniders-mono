"use client";

// =====================================================================
// The address box, from what the shopper types to where it is
// =====================================================================
// One text, written like telling a driver. The governorate it names is read
// in the browser, so it shows on the weakest connection; the area is asked of
// our Iraq places list when the shopper pauses. What is found goes into the
// form's own governorate, so its delivery fee and day follow the text.
//
// It never stands between a shopper and their order: an area that is in
// several governorates is asked about once, and when nothing is recognised or
// the list cannot be reached, the shopper picks from the 18 governorates.
// What they wrote is never changed. The box itself is address-box.client.tsx.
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
  /** The shopper turned to the box. */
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
  /** The governorate the text itself named then: another one named since wins over the pick. */
  said: GovernorateCode | null;
}

interface Asking {
  said: GovernorateCode | null;
  reading: AddressReading;
  /** The lookup's body, also its key; null when the text names no place. */
  query: string | null;
}

function askingOf(reader: Reader, text: string, picked: Picked | null): Asking {
  const own = reader.readAddress(text);
  const said = own.governorate;
  const held = picked && picked.said === said && picked.code !== said ? picked.code : null;
  const reading = held ? { ...own, governorate: held, governorateName: resolveGovernorate(held)?.name ?? "", maybe: null } : own;
  const { where, street, governorate } = reading;
  return { said, reading, query: where ? JSON.stringify({ where, street, governorate }) : null };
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
  const [left, setLeft] = useState(false);
  // What this box put in the form. Any other governorate there came from
  // elsewhere (the shopper's last order, a draft): it settles an area that is
  // in several governorates, and it comes back when the text is wiped.
  const [put, setPut] = useState<string | null>(null);
  const [known, setKnown] = useState<GovernorateCode | null>(null);
  const waiting = useRef(new Map<string, Promise<Places | null>>());

  const typed = text.trim() !== "";
  const outside = governorate === put ? null : (resolveGovernorate(governorate)?.code ?? null);
  if (outside && outside !== known) setKnown(outside);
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

  const asking = typed && reader && reader !== "failed" ? askingOf(reader, text, picked) : null;
  const query = asking?.query ?? null;
  const where = asking?.reading.where ?? "";
  const places = query === null ? [] : answers[query];
  const unreachable = reader === "failed" || places === null;

  let answer: AddressAnswer | null = null;
  if (asking && reader && reader !== "failed") {
    const before = last && goesOn(last.where, where) ? last.places : null;
    if (places !== undefined) answer = reader.settleAddress(asking.reading, places ?? [], known);
    // Asked and not answered yet: what is already sure, and what was found so far.
    else if (before || asking.reading.governorate) answer = reader.settleAddress(asking.reading, before ?? [], known);
  } else if (typed && picked) {
    answer = { state: "found", governorate: picked.code, governorateName: resolveGovernorate(picked.code)?.name ?? "", place: null, landmark: null };
  }

  useEffect(() => {
    if (typed && !reader) void load();
  }, [typed, reader, load]);

  const unanswered = query !== null && places === undefined;
  useEffect(() => {
    if (!unanswered || query === null) return;
    const timer = window.setTimeout(() => void ask(query, where), PAUSE_MS);
    return () => window.clearTimeout(timer);
  }, [unanswered, query, where, ask]);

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
    wake: () => {
      if (!reader || reader === "failed") void load();
    },
    leave: () => {
      if (!typed) return;
      setLeft(true);
      // Also once more for an address the list did not answer about.
      if (query !== null && !places) void ask(query, where);
    },
    pick: (code) => {
      setPicked({ code, said: asking?.said ?? null });
      setPut(code);
      setGovernorate(code);
    },
    settle: async () => {
      setLeft(true);
      const loaded = await load();
      if (!loaded) return { governorate: resolveGovernorate(governorate)?.code ?? "", tellsMore: typed };
      const now = askingOf(loaded, text, picked);
      const found = now.query === null ? [] : (answers[now.query] ?? (await ask(now.query, now.reading.where)) ?? []);
      const sure = loaded.settleAddress(now.reading, found, known);
      return { governorate: sure.state === "found" ? sure.governorate : "", tellsMore: now.reading.tellsMore };
    },
  };
}
