import { STORE_ROOT_DOMAIN } from "./store-address";

/** On the sign-up page's address: the visit someone left unfinished (signup_starts.id), to open the form with its answers. */
export const SIGNUP_BACK_PARAM = "back";

/** The link staff send to someone who left the sign-up: it opens where they stopped, always on the merchant app's one public address. */
export function signupBackLink(startId: string): string {
    return `https://app.${STORE_ROOT_DOMAIN}/signup?${SIGNUP_BACK_PARAM}=${encodeURIComponent(startId)}`;
}
