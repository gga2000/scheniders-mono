"use client";

// The address box for a form that has nothing of its own to say about it:
// what the address still lacks is said in the box, and the shopper is taken
// there. A form that shows all its mistakes at once asks the finder itself.

import { useEffect, useId, useState } from "react";
import type { LocaleCode } from "@scheniders/shared";
import type { GovernorateCode } from "@scheniders/shared/governorates";
import type { AddressBoxProps } from "./address-box";
import { ADDRESS_STRINGS } from "./address-strings";
import { showField } from "./show-field";
import { useAddressFinder } from "./use-address-finder";
import { useSay } from "./voice";

type Lack = "governorate" | "address";

export function useAddressBox({ text, governorate, setGovernorate, locale }: {
  text: string;
  /** The form's own governorate, "" when it has none. */
  governorate: string;
  setGovernorate: (code: GovernorateCode | "") => void;
  locale: LocaleCode;
}): {
  /** Spread on the box. */
  box: Pick<AddressBoxProps, "finder" | "field" | "error" | "governorateField" | "governorateError">;
  /** Where the order goes, or null after showing what is missing. */
  place: () => Promise<GovernorateCode | null>;
} {
  const id = useId();
  const say = useSay(locale);
  const finder = useAddressFinder({ text, governorate, setGovernorate });
  const [said, setSaid] = useState<{ lack: Lack; text: string } | null>(null);
  // Written on or picked since then, it is not said any more.
  const lack = said?.text === text && (said.lack === "address" || finder.asks) ? said.lack : null;
  // After the render that says it.
  useEffect(() => {
    if (said) showField(document.getElementById(`${id}-${said.lack}`));
  }, [said, id]);

  const mark = (what: Lack) => ({
    id: `${id}-${what}`,
    ...(lack === what ? { "aria-invalid": true, "aria-describedby": `${id}-${what}-error` } : {}),
  });
  return {
    box: {
      finder,
      field: mark("address"),
      error: lack === "address" ? say(ADDRESS_STRINGS.short) : null,
      governorateField: mark("governorate"),
      governorateError: lack === "governorate" ? say(ADDRESS_STRINGS.governorateMissing) : null,
    },
    async place() {
      const { governorate: found, tellsMore } = await finder.settle();
      if (found && tellsMore) return found;
      setSaid({ lack: found ? "address" : "governorate", text });
      return null;
    },
  };
}
