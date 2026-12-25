"use client";

import { useParams } from "next/navigation";
import { ProductReportPage } from "@/components/products/report/product-report-page";

export default function ProductReportRoute() {
    const { id } = useParams<{ id: string }>();
    return <ProductReportPage productId={id} />;
}
