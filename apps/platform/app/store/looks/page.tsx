import { Suspense } from "react";
import { LooksPage } from "@/components/store-looks/looks-page";

export default function StoreLooksPage() {
    return (
        <Suspense>
            <LooksPage />
        </Suspense>
    );
}
