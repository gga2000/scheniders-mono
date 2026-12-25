"use client";

import React, { Component, useEffect, useState, type ErrorInfo, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "@/hooks/use-toast";
import { reportOrderError } from "@/lib/order-telemetry";
import { whenPageQuiet } from "@/lib/page-quiet";

interface Props {
    children: ReactNode;
    /** Identifies which modal failed, in telemetry and in the toast. */
    name: string;
    /** Dismisses the modal so the orders page underneath stays usable. */
    onClose?: () => void;
    /** The modal is only being fetched ahead: nobody opened it, so its failure is reported and not shown. */
    ahead?: boolean;
    onFail?: () => void;
}

interface State {
    hasError: boolean;
}

/**
 * Error boundary scoped to a single orders modal.
 *
 * Without this, a throw inside any dynamically-imported modal propagates to the
 * route segment boundary (`app/orders/error.tsx`) and replaces the whole orders
 * page with an error screen — losing the user's filters, selection and scroll
 * position because one dialog failed.
 *
 * Mount this *inside* the conditional that renders the modal. That way closing
 * the modal unmounts the boundary, and reopening it gets a fresh one, so a
 * single failure does not permanently disable the dialog.
 */
export class OrderModalBoundary extends Component<Props, State> {
    state: State = { hasError: false };

    static getDerivedStateFromError(): State {
        return { hasError: true };
    }

    componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
        reportOrderError(error, {
            operation: `orders-modal:${this.props.name}`,
            extra: { componentStack: errorInfo.componentStack },
        });

        this.props.onFail?.();
        if (this.props.ahead) return;

        // A class component above the language hook: the page's lang says which words to use.
        const en = document.documentElement.lang === "en";
        if (error.name === "ChunkLoadError") {
            // Its code did not arrive: the connection, not the window.
            if (en) toast.error("Couldn't connect", "Check your internet and open it again.");
            else toast.error("ما كدرنا نتصل", "تأكد من الإنترنت وافتحها مرة ثانية.");
        } else if (en) {
            toast.error("This window did not open", "We got the error report. Your orders are fine.");
        } else {
            toast.error("ما انفتحت هاي النافذة", "وصلنا الخلل. طلباتك ما بيها شي.");
        }

        // Drop the modal rather than leaving an empty shell over the page.
        this.props.onClose?.();
    }

    render(): ReactNode {
        return this.state.hasError ? null : this.props.children;
    }
}

/** Props every orders modal exposes for open state and dismissal. */
type ModalLikeProps = {
    open?: boolean;
    isOpen?: boolean;
    onClose?: () => void;
    onOpenChange?: (open: boolean) => void;
};

/** True once the modal is first opened, or once the page has its own data, whichever is sooner. */
function useWorthHaving(isOpen: boolean): boolean {
    const queryClient = useQueryClient();
    const [had, setHad] = useState(isOpen);
    if (isOpen && !had) setHad(true);
    useEffect(() => (had ? undefined : whenPageQuiet(queryClient, () => setHad(true))), [had, queryClient]);
    return had;
}

/**
 * Wraps a modal component in its own {@link OrderModalBoundary}.
 *
 * Applied at the `dynamic()` import site so every usage is covered, including
 * modals rendered in more than one place. The boundary is keyed on the open
 * flag, so each time the modal is opened it gets a fresh boundary and a single
 * earlier failure does not leave the dialog permanently dead.
 *
 * A closed modal is left out until the page is quiet: rendering it is what
 * downloads its code, and on a slow link the code of seven windows nobody had
 * opened arrived before the orders did.
 *
 * `make` builds the `dynamic()` component. One that failed to download (no
 * internet for a moment) stays failed until the page is reloaded, so a failure
 * makes a new one for the next open.
 */
export function withOrderModalBoundary<P extends ModalLikeProps>(
    name: string,
    make: () => React.ComponentType<P>,
): React.ComponentType<P> {
    const current = { Modal: make() };
    const renew = () => {
        current.Modal = make();
    };
    function BoundedModal(props: P) {
        const isOpen = props.open ?? props.isOpen ?? false;
        if (!useWorthHaving(isOpen)) return null;
        const { Modal } = current;
        return (
            <OrderModalBoundary
                key={`${name}-${isOpen}`}
                name={name}
                ahead={!isOpen}
                onClose={props.onClose ?? (() => props.onOpenChange?.(false))}
                onFail={renew}
            >
                <Modal {...props} />
            </OrderModalBoundary>
        );
    }
    BoundedModal.displayName = `withOrderModalBoundary(${name})`;
    return BoundedModal;
}
