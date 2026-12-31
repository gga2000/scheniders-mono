"use client";

import { useMemo, useState } from "react";
import { MerchantsLangSwitch } from "@/components/merchants/merchants-lang-switch";
import { UnfinishedSignupsView } from "@/components/trials/unfinished-signups-view";
import { ConsoleLangProvider, type ConsoleLang } from "@/lib/console-lang";
import type { SignupMark, UnfinishedSignup } from "@/lib/unfinished-signups";

const HOUR = 3_600_000;

function samplePeople(now: number): UnfinishedSignup[] {
  const ago = (hours: number) => new Date(now - hours * HOUR).toISOString();
  const person = (n: number, over: Partial<UnfinishedSignup>): UnfinishedSignup => ({
    id: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
    phone: `0770000000${n}`,
    shop_name: "",
    sells: [],
    last_seen_at: ago(n),
    messaged_at: null,
    messaged_by_email: null,
    came_back: false,
    tenant_id: null,
    ...over,
  });
  return [
    person(1, { shop_name: "ليالي", sells: ["perfume", "beauty"], last_seen_at: ago(0.7) }),
    person(2, { shop_name: "Kut Shoes", sells: ["clothing"], last_seen_at: ago(5) }),
    person(3, { shop_name: "ورد البصرة", sells: ["gifts"], last_seen_at: ago(52), messaged_at: ago(26), messaged_by_email: "noor@fermi.test" }),
    person(4, {
      shop_name: "عطور دجلة",
      sells: ["perfume"],
      last_seen_at: ago(75),
      messaged_at: ago(70),
      messaged_by_email: "noor@fermi.test",
      came_back: true,
      tenant_id: "00000000-0000-4000-8000-000000000099",
    }),
  ];
}

/** People who left the sign-up, invented; the presses change this page only. */
export function UnfinishedSignupsSample() {
  const [lang, setLang] = useState<ConsoleLang>("ar");
  const now = useMemo(() => new Date(), []);
  const [people, setPeople] = useState(() => samplePeople(now.getTime()));
  const [takenOff, setTakenOff] = useState<UnfinishedSignup | null>(null);
  const mark = (person: UnfinishedSignup, to: SignupMark) => {
    setTakenOff(to === "dismissed" ? person : null);
    setPeople((all) => {
      if (to === "dismissed") return all.filter((p) => p.id !== person.id);
      if (to === "restored") return [person, ...all];
      return all.map((p) => (p.id === person.id ? { ...p, messaged_at: now.toISOString() } : p));
    });
  };
  return (
    <ConsoleLangProvider lang={lang}>
      <div lang={lang}>
        <div className="mb-4 flex justify-end">
          <MerchantsLangSwitch lang={lang} onChange={setLang} />
        </div>
        <UnfinishedSignupsView people={people} now={now} busy={false} failure={null} takenOff={takenOff} onMark={mark} />
      </div>
    </ConsoleLangProvider>
  );
}
