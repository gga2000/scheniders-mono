// The Sentry calls the storefront's browser side makes, as named exports.
// instrumentation-client.ts loads this module at idle; the error boundaries
// load it when they catch something. Importing the whole
// "@sentry/nextjs" namespace there kept every export in the chunk, so each
// shopper downloaded Session Replay, Replay Canvas and the Feedback widget
// (about 60 KB gzipped, none of it used). The Sentry packages are marked
// side-effect free, so named exports let the bundler drop the rest.
export { init, captureMessage, captureException } from "@sentry/nextjs";
