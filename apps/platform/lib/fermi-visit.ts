import {
    currentFermiVisit,
    FERMI_VISIT_ENDPOINT,
    fermiVisitBody,
    fermiVisitCookie,
    type FermiSignupEvent,
} from "@scheniders/shared/fermi-visit";

/**
 * The sign-up page's half of a counted visit to usefermi.com: which question
 * the visitor is on, which field stopped them, and the shop made at the end.
 *
 * Our own request, never PostHog's script or its recorder: the password is
 * typed on this page (audit A-04, lib/fermi-pixel.ts). Nothing typed is sent.
 */
export function countSignupStep(step: FermiSignupEvent): void {
    // The live page only: never a preview, a developer's machine or a test robot.
    if (window.location.hostname !== "app.usefermi.com" || navigator.webdriver) return;
    const now = Date.now();
    const visit = currentFermiVisit(document.cookie, now);
    if (!visit) return;
    document.cookie = fermiVisitCookie(visit, now);
    const { origin, host, pathname: path } = window.location;
    fetch(FERMI_VISIT_ENDPOINT, {
        method: "POST",
        // Outlives the page: the last step before leaving arrives too.
        keepalive: true,
        credentials: "omit",
        referrerPolicy: "origin",
        headers: { "Content-Type": "application/json" },
        body: fermiVisitBody(step, visit, { origin, host, path, userAgent: navigator.userAgent }, now),
    }).catch(() => {
        // Offline, or an ad blocker: this step goes uncounted, which is not a fault of the page to report.
    });
}
