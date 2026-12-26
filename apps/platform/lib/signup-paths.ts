export const SIGNUP_PAGE = "/signup";

/** Says on the sign-up page's address how a visitor who went to Google came back. */
export const SIGNUP_GOOGLE_PARAM = "google";
/** This browser holds a Google account now, and the page makes its shop. */
export const GOOGLE_HELD = "account";
/** Google or the auth server let nobody in. */
export const GOOGLE_FAILED = "failed";

export const SIGNUP_WITH_GOOGLE = `${SIGNUP_PAGE}?${SIGNUP_GOOGLE_PARAM}=${GOOGLE_HELD}`;
export const SIGNUP_GOOGLE_FAILED = `${SIGNUP_PAGE}?${SIGNUP_GOOGLE_PARAM}=${GOOGLE_FAILED}`;
