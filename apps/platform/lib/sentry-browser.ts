// The Sentry calls the browser makes, as named exports. Only
// lib/report-error.ts loads this module, at idle or on the first report.
// Importing the whole "@sentry/nextjs" there kept every export in the chunk,
// so each merchant downloaded Session Replay and the Feedback widget, which
// this app never turns on. Named exports let the bundler drop them.
export { captureException, init, lastEventId, setTag, setUser } from "@sentry/nextjs";
