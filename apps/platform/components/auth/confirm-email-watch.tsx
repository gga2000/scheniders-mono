import { useEmailProofWatch } from "@/hooks/use-email-proof-watch";

/** Shows nothing: notices, while `on`, that the email was confirmed on another device. */
export function ConfirmEmailWatch({ on, soon }: { on: boolean; soon: boolean }) {
    useEmailProofWatch(on, soon);
    return null;
}
