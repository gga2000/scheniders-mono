"use client";

import { useEffect, useState } from "react";
import { useStoreAddress, type StoreAddress } from "@/components/auth/store-address-field";
import type { BusinessTypeId } from "@/lib/business-types";
import { countSignupStep } from "@/lib/fermi-visit";
import { firstSignupStep, type SignupStep } from "@/lib/signup-draft";
import type { SignupHandover } from "@/lib/signup-handover";

export interface SignupDraft {
    step: SignupStep;
    goTo: (step: SignupStep) => void;
    /** «شنو تبيع؟», in the order ticked: the first picks how the shop looks. */
    sells: BusinessTypeId[];
    toggleSells: (id: BusinessTypeId) => void;
    name: string;
    setName: (name: string) => void;
    /** Offered from the name, and the owner's to change (B11). */
    address: StoreAddress;
}

/** The shop as answered so far: the form asks for it, and the page draws it beside the form. */
export function useSignupDraft(handover: SignupHandover, backFromGoogle: boolean): SignupDraft {
    const [step, goTo] = useState<SignupStep>(() => firstSignupStep(handover, backFromGoogle));
    const [sells, setSells] = useState<BusinessTypeId[]>(handover.sells);
    const [name, setName] = useState(handover.name);
    const address = useStoreAddress(name, handover.slug);
    useEffect(() => countSignupStep({ event: "Sign-up question", question: step }), [step]);
    return {
        step,
        goTo,
        sells,
        toggleSells: (id) => setSells((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id])),
        name,
        setName,
        address,
    };
}
