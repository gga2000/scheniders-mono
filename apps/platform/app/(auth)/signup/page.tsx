import { cookies, headers } from "next/headers";
import { FermiSignupPixel } from "@/components/auth/fermi-signup-pixel";
import { readGoogleOwner } from "@/lib/auth/google-owner";
import { isEmbeddedBrowser } from "@/lib/embedded-browser";
import { publicEnv } from "@/lib/env-public";
import { firstValue, type SearchParams } from "@/lib/signup-handover";
import { KEPT_ANSWERS_COOKIE, openingAnswers } from "@/lib/signup-kept-answers";
import { GOOGLE_FAILED, GOOGLE_HELD, SIGNUP_GOOGLE_PARAM } from "@/lib/signup-paths";
import { signupShopLooks } from "@/lib/signup-shop-looks";
import { openSignupStart } from "@/lib/signup-start";
import { SIGNUP_BACK_PARAM } from "@scheniders/shared/signup-back-link";
import { SignupStage } from "./signup-stage";

const LOOKS = signupShopLooks(publicEnv.NEXT_PUBLIC_STOREFRONT_ROOT_DOMAIN);

/**
 * Rendered on the server for each visit, with what the owner typed on
 * usefermi.com already in the fields, so the HTML carries the whole form.
 * Before, the form read the link in the browser (useSearchParams), which kept
 * it out of the HTML: a spinner showed until all the page's code had run
 * (1.9 s on fast wifi, 6.8 s on a slow phone link). On the way back from
 * Google it opens on the last question, with the account and every answer.
 * The link staff send to someone who left (`?back=`) opens it the same way,
 * with the answers of that visit.
 */
export default async function SignupPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
    const [params, jar, sent] = await Promise.all([searchParams, cookies(), headers()]);
    const cameBack = firstValue(params, SIGNUP_GOOGLE_PARAM);
    const [owner, left] = await Promise.all([
        cameBack === GOOGLE_HELD ? readGoogleOwner() : null,
        openSignupStart(firstValue(params, SIGNUP_BACK_PARAM)),
    ]);
    return (
        <>
            <FermiSignupPixel />
            <SignupStage
                handover={left?.answers ?? openingAnswers(params, jar.get(KEPT_ANSWERS_COOKIE)?.value)}
                startId={left?.id ?? null}
                google={{ offered: !isEmbeddedBrowser(sent.get("user-agent")), email: owner?.email ?? null, failed: cameBack === GOOGLE_FAILED }}
                looks={LOOKS}
            />
        </>
    );
}
