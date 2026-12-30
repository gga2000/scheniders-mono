"use client";

// =====================================================================
// The shared basket on the cart page
// =====================================================================
// StartTogether, under the cart's own order button: this cart becomes a basket
// that others add to. GroupPart stands where that button was once the phone is
// in one: the cart is its part, and the whole is ordered from the basket's page.
// =====================================================================

import { useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { groupBasketPath, groupTitle, type GroupSummary } from "@scheniders/shared/group-basket";
import { readCustomerMemory } from "../helpers/customer-memory";
import { useCart } from "../helpers/cart-store";
import { MaterialIcon } from "../helpers/primitives";
import { readingRowClass, readingTextClass, readsRtl } from "../helpers/reading";
import { StoreLink, useStoreBase } from "../helpers/store-context";
import { cn } from "../helpers/utils";
import { useVoice } from "../helpers/voice";
import { leaveGroup, startGroup } from "./actions";
import { Faces } from "./faces";
import { NameField } from "./name-field";
import { gs } from "./strings";

const FOCUS = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bk-focus";
const BUTTON = cn("flex min-h-[52px] w-full items-center justify-center gap-2 rounded-bk-input px-4 font-bk-body text-base font-bold transition-transform duration-bk-fast active:scale-[0.98] motion-reduce:transition-none", FOCUS);

/** `framed` is the inked card of the cart's classic style; else the soft one. */
function Card({ framed, icon, title, body, locale, children }: { framed: boolean; icon: ReactNode; title: string; body: string; locale: LocaleCode; children: ReactNode }) {
  return (
    <div className={cn("rounded-bk-card bg-bk-surface-alt p-4 text-bk-ink", framed && "border-bk border-bk-ink shadow-bk-card")}>
      <div className={cn("flex items-start gap-3", readingRowClass(locale))}>
        {icon}
        <div className={cn("min-w-0 flex-1", readingTextClass(locale))}>
          <h2 className="text-balance font-bk-display text-[19px] font-black leading-[1.3]">{title}</h2>
          <p className="mt-0.5 text-pretty font-bk-body text-sm text-bk-ink-soft">{body}</p>
        </div>
      </div>
      {children}
    </div>
  );
}

export function StartTogether({ tenantId, locale, framed }: { tenantId: string; locale: LocaleCode; framed: boolean }) {
  const base = useStoreBase();
  const voice = useVoice();
  const id = useId();
  const field = useRef<HTMLInputElement>(null);
  const [name, setName] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [trouble, setTrouble] = useState<"nameMissing" | "failed" | null>(null);

  function write(value: string) {
    setName(value);
    setTrouble(null);
  }

  async function start(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const known = name ?? readCustomerMemory(tenantId)?.customer_name ?? "";
    if (!known.trim()) {
      // The first press asks for the name; the next says that it is missing.
      if (name === null) setName("");
      else setTrouble("nameMissing");
      field.current?.focus();
      return;
    }
    setBusy(true);
    setTrouble(null);
    const answer = await startGroup(tenantId, known);
    // Busy until the basket's own page is on the screen.
    if (answer.kind === "in") return window.location.assign(`${base}${groupBasketPath(answer.group.code)}`);
    setBusy(false);
    // What this phone remembered is no name: ask for one.
    if (answer.kind === "refused") setName(known);
    setTrouble(answer.kind === "refused" ? "nameMissing" : "failed");
  }

  return (
    <Card framed={framed} icon={<MaterialIcon name="group" className="text-[22px]" />} title={gs("together", locale)} body={voice(gs("togetherBody", locale))} locale={locale}>
      <form noValidate onSubmit={(event) => void start(event)} className="mt-3 flex flex-col gap-2.5">
        {name === null ? null : (
          <NameField ref={field} id={id} value={name} onChange={write} missing={trouble === "nameMissing"} autoFocus locale={locale} />
        )}
        <button type="submit" aria-busy={busy || undefined} disabled={busy} className={cn(BUTTON, "border-bk border-bk-ink bg-transparent disabled:opacity-60", readingRowClass(locale))}>
          {busy ? <MaterialIcon name="progress_activity" className="animate-spin text-xl motion-reduce:animate-none" /> : null}
          {gs("makeOne", locale)}
        </button>
        {trouble === "failed" ? <p role="alert" className="text-center font-bk-body text-sm font-bold text-bk-danger">{voice(gs("failed", locale))}</p> : null}
      </form>
    </Card>
  );
}

export function GroupPart({ group, tenantId, locale, framed }: { group: GroupSummary; tenantId: string; locale: LocaleCode; framed: boolean }) {
  const none = useCart((s) => s.items.length === 0);
  const voice = useVoice();
  const [state, setState] = useState<"still" | "leaving" | "failed">("still");
  const basket = groupTitle(group.owner, locale);

  async function leave() {
    setState("leaving");
    const answer = await leaveGroup(tenantId, group.code);
    // Once the phone is out, the cart is an order of its own again and this card is gone.
    if (answer.kind !== "left") setState("failed");
  }

  return (
    <div data-group-part="">
      <Card
        framed={framed}
        icon={<Faces names={group.names} rtl={readsRtl(locale)} ring="border-bk-surface-alt" />}
        title={voice(gs(none ? "noneYet" : "yours", locale, { basket }))}
        body={voice(gs(none ? "noneYetBody" : "yoursBody", locale))}
        locale={locale}
      >
        <StoreLink href={groupBasketPath(group.code)} className={cn(BUTTON, "mt-3.5 bg-bk-secondary text-bk-on-secondary", readingRowClass(locale))}>
          {voice(gs("open", locale, { basket }))}
          <MaterialIcon name={readsRtl(locale) ? "arrow_back" : "arrow_forward"} className="text-xl" />
        </StoreLink>
        <button type="button" onClick={() => void leave()} disabled={state === "leaving"} className={cn("mx-auto mt-1 flex min-h-11 items-center px-3 font-bk-body text-sm font-bold underline underline-offset-4 disabled:opacity-60", FOCUS)}>
          {gs("alone", locale)}
        </button>
        {state === "failed" ? <p role="alert" className="text-center font-bk-body text-sm font-bold text-bk-danger">{voice(gs("failed", locale))}</p> : null}
      </Card>
    </div>
  );
}
