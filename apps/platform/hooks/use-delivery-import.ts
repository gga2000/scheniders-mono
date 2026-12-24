import { useState, useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/components/auth/auth-provider";
import { planLimitOf } from "@/lib/plan-limit-reply";
import { planAllowanceKey } from "@/hooks/use-plan-allowance";
import { useUpgradeStore } from "@/store/use-upgrade-store";
import { useLanguage } from "@/hooks/use-language";
import { useToast } from "@/hooks/use-toast";
import type {
    ParsedDeliveryPDF,
    MatchedRow,
    DeliveryImportSummary,
    RowResolution,
    ResolutionAction,
} from "@/types/delivery-import";
import { authedFetch, readApiJson, type ApiReply } from "@/lib/authed-fetch";

type ExistingImport = { id: string; created_at: string; status: string } | null;

export type ImportStep = "upload" | "processing" | "review" | "confirming" | "done";

interface ConfirmResult {
    importId: string;
    processed: number;
    failed: number;
    skipped: number;
    errors: string[];
}

export function useDeliveryImport() {
    const { session, tenantId } = useAuth();
    const { toast } = useToast();
    const { t } = useLanguage();
    const queryClient = useQueryClient();
    const showUpgrade = useUpgradeStore((s) => s.show);

    const [step, setStep] = useState<ImportStep>("upload");
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    // Parsed data
    const [parsedPDF, setParsedPDF] = useState<ParsedDeliveryPDF | null>(null);
    const [filename, setFilename] = useState<string>("");

    // Match results
    const [matches, setMatches] = useState<MatchedRow[]>([]);
    const [summary, setSummary] = useState<DeliveryImportSummary | null>(null);
    const [existingImport, setExistingImport] = useState<ExistingImport>(null);

    // Confirm results
    const [confirmResult, setConfirmResult] = useState<ConfirmResult | null>(null);

    /** Step 1: Upload and parse a PDF file */
    const uploadAndParse = useCallback(
        async (file: File) => {
            if (!session?.access_token) {
                setError("Not authenticated. Please log in and try again.");
                return;
            }

            setIsLoading(true);
            setError(null);
            setStep("processing");

            try {
                const formData = new FormData();
                formData.append("file", file);

                const response = await authedFetch("/api/delivery-import/parse", {
                    method: "POST",
                    body: formData,
                });

                const result = await readApiJson<ApiReply<ParsedDeliveryPDF, { filename?: string }>>(response);

                // Start's 4 statements this month are used: the upgrade moment, not an error.
                const limit = planLimitOf(result);
                if (limit) {
                    setStep("upload");
                    showUpgrade(limit.feature);
                    return;
                }
                if (!result.success) {
                    throw new Error(result.error || "Failed to parse PDF");
                }

                const parsed: ParsedDeliveryPDF = result.data;
                setParsedPDF(parsed);
                setFilename(result.filename || file.name);

                // Check for validation errors
                if (parsed.validationErrors.length > 0) {
                    toast({
                        variant: "warning",
                        title: t("deliveryImport.toast.check"),
                        description: parsed.validationErrors.join("; "),
                    });
                }

                // Auto-proceed to matching
                await matchOrders(parsed);
            } catch (err) {
                const msg = err instanceof Error ? err.message : "Failed to parse PDF";
                setError(msg);
                setStep("upload");
                toast({
                    variant: "error",
                    title: t("deliveryImport.toast.parseFailed"),
                    description: msg,
                });
            } finally {
                setIsLoading(false);
            }
        },
        [session, toast, t, showUpgrade]
    );

    /** Step 2: Match parsed PDF rows against database orders */
    const matchOrders = useCallback(
        async (parsed: ParsedDeliveryPDF) => {
            if (!session?.access_token) {
                setError("Not authenticated");
                return;
            }

            setIsLoading(true);

            try {
                const response = await authedFetch("/api/delivery-import/match", {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                    },
                    body: JSON.stringify({ parsedPDF: parsed }),
                });

                const result = await readApiJson<ApiReply<{ matches: MatchedRow[]; summary: DeliveryImportSummary; existingImport: ExistingImport }>>(response);

                if (!result.success) {
                    throw new Error(result.error || "Failed to match orders");
                }

                setMatches(result.data.matches);
                setSummary(result.data.summary);
                setExistingImport(result.data.existingImport);
                setStep("review");
            } catch (err) {
                const msg = err instanceof Error ? err.message : "Failed to match orders";
                setError(msg);
                setStep("upload");
                toast({
                    variant: "error",
                    title: t("deliveryImport.toast.matchFailed"),
                    description: msg,
                });
            } finally {
                setIsLoading(false);
            }
        },
        [session, toast, t]
    );

    /** Step 3: Confirm import — update selected orders to "delivered" */
    const confirmImport = useCallback(
        async (selectedRowNumbers: Set<number>, resolutions?: Map<number, RowResolution>) => {
            if (!parsedPDF || matches.length === 0) return;

            if (!session?.access_token) {
                setError("Not authenticated");
                return;
            }

            setIsLoading(true);
            setError(null);
            setStep("confirming");

            try {
                const confirmedItems: Array<{
                    pdfRowNumber: number;
                    orderId: string;
                    matchCategory: string;
                    matchDetails: string;
                    resolutionAction?: ResolutionAction;
                    resolutionNote?: string;
                }> = [];

                const skippedItems: Array<{
                    pdfRowNumber: number;
                    orderId: string | null;
                    matchCategory: string;
                    matchDetails: string;
                    resolutionAction?: ResolutionAction;
                    resolutionNote?: string;
                }> = [];

                for (const match of matches) {
                    const resolution = resolutions?.get(match.pdfRow.rowNumber);

                    if (
                        selectedRowNumbers.has(match.pdfRow.rowNumber) &&
                        match.order
                    ) {
                        confirmedItems.push({
                            pdfRowNumber: match.pdfRow.rowNumber,
                            orderId: match.order.id,
                            matchCategory: match.category,
                            matchDetails: match.matchDetails,
                            resolutionAction: resolution?.action,
                            resolutionNote: resolution?.note,
                        });
                    } else {
                        skippedItems.push({
                            pdfRowNumber: match.pdfRow.rowNumber,
                            orderId: match.order?.id || null,
                            matchCategory: match.category,
                            matchDetails: match.matchDetails,
                            resolutionAction: resolution?.action,
                            resolutionNote: resolution?.note,
                        });
                    }
                }

                const response = await authedFetch("/api/delivery-import/confirm", {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                    },
                    body: JSON.stringify({
                        parsedPDF,
                        confirmedItems,
                        skippedItems,
                        filename,
                    }),
                });

                const result = await readApiJson<ApiReply<ConfirmResult>>(response);
                void queryClient.invalidateQueries({ queryKey: planAllowanceKey(tenantId, "prime_statements") });

                const limit = planLimitOf(result);
                if (limit) {
                    setStep("review");
                    showUpgrade(limit.feature);
                    return;
                }
                if (!result.success) {
                    throw new Error(result.error || "Failed to confirm import");
                }

                setConfirmResult(result.data);
                setStep("done");

                toast({
                    variant: "success",
                    title: t("deliveryImport.toast.done"),
                    description: result.data.failed > 0
                        ? t("deliveryImport.toast.doneFailed", { count: result.data.processed, failed: result.data.failed })
                        : t("deliveryImport.toast.doneBody", { count: result.data.processed }),
                });
            } catch (err) {
                const msg = err instanceof Error ? err.message : "Failed to confirm import";
                setError(msg);
                setStep("review");
                toast({
                    variant: "error",
                    title: t("deliveryImport.toast.confirmFailed"),
                    description: msg,
                });
            } finally {
                setIsLoading(false);
            }
        },
        [parsedPDF, matches, filename, session, toast, t, queryClient, tenantId, showUpgrade]
    );

    /** Reset all state */
    const reset = useCallback(() => {
        setStep("upload");
        setIsLoading(false);
        setError(null);
        setParsedPDF(null);
        setFilename("");
        setMatches([]);
        setSummary(null);
        setExistingImport(null);
        setConfirmResult(null);
    }, []);

    return {
        // State
        step,
        isLoading,
        error,
        parsedPDF,
        filename,
        matches,
        summary,
        existingImport,
        confirmResult,

        // Actions
        uploadAndParse,
        confirmImport,
        reset,
    };
}
