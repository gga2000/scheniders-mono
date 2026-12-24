import { useState, useEffect, useCallback } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { useLanguage } from "@/hooks/use-language";
import { useToast } from "@/hooks/use-toast";
import type { DeliveryImport } from "@/types/delivery-import";
import { authedFetch, readApiJson, type ApiReply } from "@/lib/authed-fetch";

export function useDeliveryHistory() {
    const { session } = useAuth();
    const { toast } = useToast();
    const { t } = useLanguage();

    const [imports, setImports] = useState<DeliveryImport[]>([]);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const fetchImports = useCallback(async () => {
        if (!session?.access_token) return;

        setIsLoading(true);
        setError(null);

        try {
            const response = await authedFetch("/api/delivery-import/history");

            const result = await readApiJson<ApiReply<DeliveryImport[]>>(response);

            if (!result.success) {
                throw new Error(result.error || "Failed to fetch import history");
            }

            setImports(result.data);
        } catch (err) {
            const msg = err instanceof Error ? err.message : "Failed to fetch history";
            setError(msg);
        } finally {
            setIsLoading(false);
        }
    }, [session]);

    useEffect(() => {
        fetchImports();
    }, [fetchImports]);

    const completeImport = useCallback(
        async (importId: string, actualAmountReceived: number) => {
            if (!session?.access_token) return;

            try {
                const response = await authedFetch("/api/delivery-import/complete", {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                    },
                    body: JSON.stringify({ importId, actualAmountReceived }),
                });

                const result = await readApiJson<ApiReply<{ updatedCount: number }>>(response);

                if (!result.success) {
                    throw new Error(result.error || "Failed to complete import");
                }

                toast({
                    variant: "success",
                    title: t("deliveryImport.toast.closed"),
                    description: t("deliveryImport.toast.closedBody", { count: result.data.updatedCount }),
                });

                await fetchImports();
            } catch (err) {
                const msg = err instanceof Error ? err.message : "Failed to complete import";
                toast({
                    variant: "error",
                    title: t("deliveryImport.toast.closeFailed"),
                    description: msg,
                });
            }
        },
        [session, toast, t, fetchImports]
    );

    const rollbackImport = useCallback(
        async (importId: string) => {
            if (!session?.access_token) return;

            try {
                const response = await authedFetch("/api/delivery-import/rollback", {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                    },
                    body: JSON.stringify({ importId }),
                });

                const result = await readApiJson<ApiReply<{ restored: number; changedSince: number }>>(response);

                if (!result.success) {
                    throw new Error(result.error || "Failed to roll back import");
                }

                toast({
                    variant: "success",
                    title: t("deliveryImport.toast.undone"),
                    description: result.data.changedSince > 0
                        ? t("deliveryImport.toast.undoneKept", { count: result.data.restored, kept: result.data.changedSince })
                        : t("deliveryImport.toast.undoneBody", { count: result.data.restored }),
                });

                await fetchImports();
            } catch (err) {
                const msg = err instanceof Error ? err.message : "Failed to roll back import";
                toast({
                    variant: "error",
                    title: t("deliveryImport.toast.undoFailed"),
                    description: msg,
                });
            }
        },
        [session, toast, t, fetchImports]
    );

    return {
        imports,
        isLoading,
        error,
        fetchImports,
        completeImport,
        rollbackImport,
    };
}
