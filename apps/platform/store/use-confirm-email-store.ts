import { create } from "zustand";

/** What the owner was about to do when the app asked for the email first. */
export type ConfirmEmailReason = "team" | "password";

/**
 * The one "confirm your email" window of the app
 * (components/auth/confirm-email-host.tsx): the line at the top of the pages
 * opens it, and so does what waits for the email, with its reason.
 */
interface ConfirmEmailState {
    open: boolean;
    reason: ConfirmEmailReason | null;
    show: (reason?: ConfirmEmailReason) => void;
    hide: () => void;
}

export const useConfirmEmailStore = create<ConfirmEmailState>()((set) => ({
    open: false,
    reason: null,
    show: (reason) => set({ open: true, reason: reason ?? null }),
    hide: () => set({ open: false }),
}));
