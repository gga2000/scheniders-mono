"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { useVoice } from "@scheniders/sections/helpers/voice";
import { MaterialIcon } from "@/components/schneiders/primitives";
import { ADDRESS_MAX, ADDRESS_MIN } from "@/lib/address-limits";

const COPY = {
  ar: {
    title: "وين نوصّل طلبك؟",
    lead: "المندوب ما لكى عنوانك لطلبك رقم",
    label: "عنوانك",
    hint: "المنطقة، الشارع أو المحلة، وأقرب نقطة دالة",
    pin: "ضيف موقعي هسه",
    pinned: "انضاف موقعك",
    pinHint: "بس إذا إنت بمكان التوصيل هسه.",
    pinFailed: "ما كدرنا نعرف موقعك. اكتب العنوان وهو يكفي.",
    send: "دز العنوان",
    sending: "دا ندز…",
    short: "اكتب العنوان بتفصيل أكثر.",
    failed: "ما كدرنا ندز العنوان. جرّب مرة ثانية.",
    done: "وصلنا عنوانك",
    doneBody: "نرجع ندز طلبك عليه. خلي موبايلك مفتوح.",
    edit: "صحّح العنوان",
    expired: "هذا الرابط انتهى",
    expiredBody: "راسل المتجر حتى يدزلك رابط جديد.",
  },
  en: {
    title: "Where should we deliver?",
    lead: "The driver could not find your address for order",
    label: "Your address",
    hint: "Area, street, and the nearest landmark",
    pin: "Add my location now",
    pinned: "Location added",
    pinHint: "Only if you are at the delivery place now.",
    pinFailed: "We could not read your location. The written address is enough.",
    send: "Send address",
    sending: "Sending…",
    short: "Please write the address in more detail.",
    failed: "We could not send the address. Try again.",
    done: "We have your address",
    doneBody: "We will send your order there. Please keep your phone on.",
    edit: "Correct the address",
    expired: "This link has expired",
    expiredBody: "Message the shop for a new one.",
  },
} as const;

const PIN_TIMEOUT_MS = 15_000;

/** The customer's side of «اطلب العنوان»: one box, an optional pin, one button. */
export function AddressForm({
  locale,
  store,
  token,
  order,
  sent,
}: {
  locale: keyof typeof COPY;
  store: string;
  token: string;
  /** Null when the link is unknown or over. */
  order: string | null;
  /** What was already sent through this link. */
  sent: string | null;
}) {
  const voice = useVoice();
  const copy = (line: keyof (typeof COPY)["en"]) => voice(COPY[locale][line]);
  const [address, setAddress] = useState(sent ?? "");
  const [pin, setPin] = useState<{ lat: number; lng: number } | null>(null);
  const [pinState, setPinState] = useState<"idle" | "busy" | "failed">("idle");
  const [state, setState] = useState<"edit" | "sending" | "done" | "expired">(order === null ? "expired" : sent === null ? "edit" : "done");
  const [problem, setProblem] = useState<string | null>(null);

  const locate = () => {
    if (!("geolocation" in navigator)) {
      setPinState("failed");
      return;
    }
    setPinState("busy");
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setPin({ lat: coords.latitude, lng: coords.longitude });
        setPinState("idle");
      },
      () => setPinState("failed"),
      { enableHighAccuracy: true, timeout: PIN_TIMEOUT_MS },
    );
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (address.trim().length < ADDRESS_MIN) {
      setProblem(copy("short"));
      return;
    }
    setProblem(null);
    setState("sending");
    try {
      const res = await fetch("/api/orders/address", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, address: address.trim(), pin }),
      });
      if (res.status === 404) {
        setState("expired");
        return;
      }
      if (!res.ok) throw new Error(String(res.status));
      setState("done");
    } catch {
      setProblem(copy("failed"));
      setState("edit");
    }
  };

  if (state === "expired") {
    return (
      <Card store={store} icon="schedule" title={copy("expired")}>
        <p dir="auto" className="text-base text-bk-ink-soft">{copy("expiredBody")}</p>
      </Card>
    );
  }
  if (state === "done") {
    return (
      <Card store={store} icon="check_circle" title={copy("done")}>
        <p dir="auto" className="w-full rounded-2xl bg-black/[0.05] px-4 py-3 text-base font-semibold">{address}</p>
        <p dir="auto" className="text-base text-bk-ink-soft">{copy("doneBody")}</p>
        <button type="button" onClick={() => setState("edit")} className="min-h-11 font-label text-sm font-bold underline underline-offset-4">
          {copy("edit")}
        </button>
      </Card>
    );
  }
  return (
    <Card store={store} icon="location_on" title={copy("title")}>
      <p dir="auto" className="text-base text-bk-ink-soft">
        {copy("lead")} <bdi className="font-bold tabular-nums">{order}</bdi>
      </p>
      <form onSubmit={submit} noValidate className="flex w-full flex-col gap-3">
        <textarea
          dir="auto"
          rows={4}
          maxLength={ADDRESS_MAX}
          autoComplete="street-address"
          aria-label={copy("label")}
          placeholder={copy("hint")}
          value={address}
          onChange={(e) => setAddress(e.target.value)}
          className="w-full resize-none rounded-2xl border-2 border-black/15 bg-white px-4 py-3 text-base text-[#1a1a1a] placeholder:text-black/45 focus:border-[var(--bk-primary,#1a1a1a)] focus:outline-none"
        />
        <button
          type="button"
          onClick={locate}
          disabled={pinState === "busy"}
          aria-pressed={pin !== null}
          className="inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl border-2 border-black/15 px-4 text-base font-bold transition-colors disabled:opacity-60 aria-pressed:border-[#1f8a50] aria-pressed:bg-[#e3f2e9] aria-pressed:text-[#165c39]"
        >
          <MaterialIcon name={pin ? "check_circle" : "home_pin"} className="text-xl" />
          {pin ? copy("pinned") : copy("pin")}
        </button>
        <p dir="auto" role="status" className="text-sm text-bk-ink-soft">
          {pinState === "failed" ? copy("pinFailed") : copy("pinHint")}
        </p>
        {problem && (
          <p dir="auto" role="alert" className="rounded-xl bg-[#fbeae8] px-3 py-2 text-sm font-bold text-[#8f1d13]">
            {problem}
          </p>
        )}
        <button
          type="submit"
          disabled={state === "sending"}
          className="min-h-13 rounded-2xl bg-[var(--bk-primary,#1a1a1a)] px-6 py-3.5 text-lg font-bold text-[var(--bk-on-primary,#ffffff)] transition-transform active:scale-[0.98] disabled:opacity-60 motion-reduce:transition-none"
        >
          {state === "sending" ? copy("sending") : copy("send")}
        </button>
      </form>
    </Card>
  );
}

function Card({ store, icon, title, children }: { store: string; icon: string; title: string; children: ReactNode }) {
  return (
    <section className="mx-auto flex w-full max-w-md flex-col items-center gap-4 rounded-[28px] bg-[var(--bk-surface-alt,#f7f4ee)] p-6 text-center text-[var(--bk-ink,#1a1a1a)]">
      <p dir="auto" className="font-label text-sm font-bold text-bk-ink-soft">{store}</p>
      <MaterialIcon name={icon} className="text-5xl" />
      <h1 dir="auto" className="font-display text-2xl font-black text-balance">{title}</h1>
      {children}
    </section>
  );
}
