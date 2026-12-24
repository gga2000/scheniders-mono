"use client";

import { useCallback } from "react";
import { useLanguage } from "@/hooks/use-language";
import { errorText } from "@/lib/error-text";

/** Turns a raw error message into what the merchant should read, in the app's language. */
export function useErrorText(): (message: string) => string {
    const { t, language } = useLanguage();
    return useCallback((message: string) => errorText(message, language, t), [t, language]);
}
