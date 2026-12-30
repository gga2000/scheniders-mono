"use client";

import { useEffect, useRef, useState, useTransition, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import type { LocaleCode } from "@scheniders/shared";
import { GROUP_BASKET_PEOPLE, groupName } from "@scheniders/shared/group-basket";
import { joinGroup } from "@scheniders/sections/group-basket/actions";
import { NameField } from "@scheniders/sections/group-basket/name-field";
import { gs } from "@scheniders/sections/group-basket/strings";
import { useCart } from "@scheniders/sections/helpers/cart-store";
import { readCustomerMemory } from "@scheniders/sections/helpers/customer-memory";
import { EARLY_FORM } from "@scheniders/sections/helpers/early-form";
import { MaterialIcon } from "@scheniders/sections/helpers/primitives";
import { readingTextClass, readsRtl } from "@scheniders/sections/helpers/reading";
import { SOFT_PRIMARY, SoftPrimaryBody } from "@scheniders/sections/helpers/soft-commerce";
import { useStoreBase } from "@scheniders/sections/helpers/store-context";
import { useEarlyFormInput } from "@scheniders/sections/helpers/use-early-form-input";
import { cn } from "@scheniders/sections/helpers/utils";
import { useVoice } from "@scheniders/sections/helpers/voice";
import { BASKET_BODY, BASKET_PAGE, BottomBar } from "./basket-page";
import { GroupHead } from "./group-head";
import { SeeStore } from "./group-links";
import { groupPeople, gw } from "./group-strings";

/**
 * The basket as somebody sees it who got its link: whose it is, who took what
 * so far (`children`), and one field. With their name they are in, and the
 * store opens with the basket's bar on every page.
 */
export function GroupJoin({ tenantId, code, title, names, inside, locale, children }: {
  tenantId: string;
  code: string;
  title: string;
  names: readonly string[];
  /** The title of the other basket this phone is in. */
  inside: string | null;
  locale: LocaleCode;
  children: ReactNode;
}) {
  const router = useRouter();
  const voice = useVoice();
  const base = useStoreBase();
  const form = useRef<HTMLFormElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const holdsPieces = useCart((s) => s.items.length > 0);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  const [trouble, setTrouble] = useState<"nameMissing" | "failed" | "full" | null>(null);

  useEffect(() => {
    const known = groupName(readCustomerMemory(tenantId)?.customer_name ?? "");
    if (known) setName((was) => was || known);
  }, [tenantId]);
  useEarlyFormInput(form);

  function write(value: string) {
    setName(value);
    setTrouble(null);
  }

  async function comeIn(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (!groupName(name)) {
      setTrouble("nameMissing");
      field.current?.focus();
      return;
    }
    setBusy(true);
    setTrouble(null);
    const answer = await joinGroup(tenantId, code, name);
    // Busy until the store is on the screen.
    if (answer.kind === "in") return window.location.assign(base || "/");
    setBusy(false);
    // Somebody ordered it, or took the last place, while the name was written: the page says so.
    if (answer.kind === "closed" || answer.kind === "full") startRefresh(() => router.refresh());
    if (answer.kind === "closed") return;
    setTrouble(answer.kind === "full" ? "full" : answer.kind === "refused" ? "nameMissing" : "failed");
  }

  if (trouble === "full" || names.length >= GROUP_BASKET_PEOPLE) {
    return (
      <div className={BASKET_PAGE}>
        <div className={BASKET_BODY}>
          <GroupHead title={title} names={names} line={gw("full", locale, voice, { people: groupPeople(GROUP_BASKET_PEOPLE, locale) })} locale={locale} />
          {children}
          <SeeStore locale={locale} />
        </div>
      </div>
    );
  }
  const kept = inside ? gw("moves", locale, voice, { basket: inside }) : holdsPieces ? gw("waits", locale, voice) : null;
  const waiting = busy || refreshing;
  return (
    <form ref={form} noValidate {...EARLY_FORM} onSubmit={(event) => void comeIn(event)} className={BASKET_PAGE}>
      <div className={BASKET_BODY}>
        <GroupHead title={title} names={names} line={gw("invited", locale, voice)} locale={locale} />
        <div className="mb-4 mt-3.5">
          <NameField ref={field} id="group-name" value={name} onChange={write} missing={trouble === "nameMissing"} locale={locale} />
          {kept ? <p className={cn("mt-2 text-pretty font-bk-body text-sm text-bk-ink-soft", readingTextClass(locale))}>{kept}</p> : null}
        </div>
        {children}
      </div>
      <BottomBar>
        {trouble === "failed" ? <p role="alert" className="mb-3 text-center font-bk-body text-sm font-bold text-bk-danger">{voice(gs("failed", locale))}</p> : null}
        <button type="submit" disabled={waiting} aria-busy={waiting || undefined} className={SOFT_PRIMARY}>
          <SoftPrimaryBody label={gw("add", locale, voice)} rtl={readsRtl(locale)} busy={waiting} mark={<MaterialIcon name="add" className="text-xl" />} />
        </button>
      </BottomBar>
    </form>
  );
}
