"use client";

import type { MouseEvent } from "react";
import { resolveI18n, type LocaleCode } from "@scheniders/shared";
import { groupMessage } from "@scheniders/shared/group-basket";
import { MaterialIcon } from "@scheniders/sections/helpers/primitives";
import { readingRowClass, readsRtl } from "@scheniders/sections/helpers/reading";
import { SOFT_PRIMARY, SOFT_QUIET, SoftPrimaryBody } from "@scheniders/sections/helpers/soft-commerce";
import { StoreLink } from "@scheniders/sections/helpers/store-context";
import { cn } from "@scheniders/sections/helpers/utils";
import { gw } from "./group-strings";
import { S } from "./strings";

/** «ضيف اللي تريده»: to the store, whose pages now all add to the basket. */
export function AddLink({ locale }: { locale: LocaleCode }) {
  return (
    <StoreLink href="/" className={SOFT_PRIMARY}>
      <SoftPrimaryBody label={gw("add", locale)} rtl={readsRtl(locale)} mark={<MaterialIcon name="add" className="text-xl" />} />
    </StoreLink>
  );
}

export function SeeStore({ locale }: { locale: LocaleCode }) {
  return <StoreLink href="/" className={cn(SOFT_QUIET, "mt-3")}>{resolveI18n(S.store, locale)}</StoreLink>;
}

/** Sends the basket's link to the others: through the phone's own list of apps, or straight into WhatsApp where a browser has none. */
export function ShareLink({ url, main, locale }: { url: string; main: boolean; locale: LocaleCode }) {
  const text = groupMessage(url, locale);
  const chat = `https://wa.me/?text=${encodeURIComponent(text)}`;

  async function send(event: MouseEvent) {
    if (typeof navigator.share !== "function") return;
    event.preventDefault();
    try {
      await navigator.share({ text });
    } catch (error: unknown) {
      // They closed the list again.
      if (error instanceof DOMException && error.name === "AbortError") return;
      window.location.assign(chat);
    }
  }

  return (
    <a href={chat} target="_blank" rel="noopener noreferrer" onClick={(event) => void send(event)} className={main ? SOFT_PRIMARY : cn(SOFT_QUIET, "mt-3", readingRowClass(locale))}>
      {main ? (
        <SoftPrimaryBody label={gw("share", locale)} rtl={readsRtl(locale)} mark={<MaterialIcon name="person_add" className="text-xl" />} />
      ) : (
        <>
          <MaterialIcon name="person_add" className="text-xl" />
          {gw("shareMore", locale)}
        </>
      )}
    </a>
  );
}
