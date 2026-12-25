"use client";

import dynamic from "next/dynamic";
import { useHelperStatus } from "@/hooks/use-helper";

/** Loaded only in shops that have the helper, so every other shop downloads nothing for it. */
const HelperPanel = dynamic(() => import("@/components/helper/helper-panel").then((m) => m.HelperPanel), { ssr: false });

export function HelperHost() {
    const { data } = useHelperStatus();
    return data?.on ? <HelperPanel status={data} /> : null;
}
