import type { ReactNode } from "react";
import { WholesaleFrame } from "@/components/wholesale/wholesale-frame";

/** «الجملة»: shops that buy in dozens, their accounts and lists. Only for a store that has it switched on (tenants.wholesale_on). */
export default function WholesaleLayout({ children }: { children: ReactNode }) {
    return <WholesaleFrame>{children}</WholesaleFrame>;
}
