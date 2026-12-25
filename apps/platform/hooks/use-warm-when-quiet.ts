"use client";

import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { whenPageQuiet } from "@/lib/page-quiet";
import { warmPart } from "@/components/layout/lazy-part";

/** Downloads a closed part of the shell once the page has its own data, so it is there when it is first opened. */
export function useWarmWhenQuiet<T>(load: Parameters<typeof warmPart<T>>[0]): void {
    const queryClient = useQueryClient();
    useEffect(() => whenPageQuiet(queryClient, () => warmPart(load)), [queryClient, load]);
}
