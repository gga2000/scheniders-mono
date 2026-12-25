"use client";

import { AnimatePresence } from "framer-motion";
import { Dialog } from "@scheniders/ui/dialog";
import { PhoneNewOrder } from "@/components/mobile/orders/new-order/phone-new-order";
import { useIsMobile } from "@/hooks/use-mobile";
import { BulkUploadModal } from "./bulk-upload-modal";
import { CreateOrderWindow } from "./create-order/create-order-window";
import { useCreateOrderModel, type CreateOrderModalProps } from "./create-order/use-create-order-model";
import { useCreateOrderMoney } from "./create-order/use-create-order-money";
import { ProductPicker } from "./product-picker";
export type { CreateOrderModalInitialData } from "./create-order/use-create-order-model";

/** New order. Wide screens get the two-column window, phones a full sheet; both work on the same model. */
export function CreateOrderModal(props: CreateOrderModalProps) {
    const m = useCreateOrderModel(props);
    const money = useCreateOrderMoney(m);
    const { open, onCreate, showProductPicker, setShowProductPicker, showBulkUpload, setShowBulkUpload, handleClose } = m;
    const isMobile = useIsMobile();

    return (
        <>
            {/* Stays modal while the product picker is open: Radix renders a different
                content component for modal and non-modal, so flipping `modal` remounted the
                form and threw its scroll back to the top after every added product. The
                picker is a Radix dialog of its own and stacks on top of this one. */}
            <Dialog open={open} onOpenChange={() => { if (!showProductPicker) handleClose(); }}>
                {isMobile
                    ? <AnimatePresence>{open && <PhoneNewOrder m={m} money={money} />}</AnimatePresence>
                    : <CreateOrderWindow m={m} money={money} />}
            </Dialog>

            <ProductPicker open={showProductPicker} onClose={() => setShowProductPicker(false)} onPick={money.addLines} />

            {/* Each ready row is created like a New order. */}
            <BulkUploadModal open={showBulkUpload} onClose={() => setShowBulkUpload(false)} onCreate={onCreate} />
        </>
    );
}
