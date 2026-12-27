export type LoginMethod = "email" | "google" | "passkey";

const KEY = "fermi:last-login-method";

/** The way this browser last signed in, to point a returning owner at the same door. */
export function readLastMethod(): LoginMethod | null {
    try {
        const value = window.localStorage.getItem(KEY);
        return value === "email" || value === "google" || value === "passkey" ? value : null;
    } catch {
        // Storage is blocked (private mode, strict settings): the hint is simply not shown.
        return null;
    }
}

export function rememberMethod(method: LoginMethod): void {
    try {
        window.localStorage.setItem(KEY, method);
    } catch {
        // Storage is blocked: signing in must not fail over a cosmetic hint.
    }
}
