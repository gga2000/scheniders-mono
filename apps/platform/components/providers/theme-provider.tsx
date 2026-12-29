"use client"

import * as React from "react"
import { usePathname } from "next/navigation"
import { ThemeProvider as NextThemesProvider } from "next-themes"

/** Drawn for a light page only: the sign-in screens and the landing page. */
const LIGHT_ONLY = /^\/(login|signup|forgot-password|reset-password|join|pair|oauth|landing)(\/|$)/

export function ThemeProvider({
    children,
    ...props
}: React.ComponentProps<typeof NextThemesProvider>) {
    const pathname = usePathname()
    return (
        <NextThemesProvider {...props} forcedTheme={LIGHT_ONLY.test(pathname) ? "light" : undefined}>
            {children}
        </NextThemesProvider>
    )
}
