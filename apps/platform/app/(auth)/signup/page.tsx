import { cookies, headers } from "next/headers";
import { FermiSignupPixel } from "@/components/auth/fermi-signup-pixel";
import { readGoogleOwner } from "@/lib/auth/google-owner";
import { isEmbeddedBrowser } from "@/lib/embedded-browser";
import { publicEnv } from "@/lib/env-public";
import { firstValue, type SearchParams } from "@/lib/signup-handover";
import { KEPT_ANSWERS_COOKIE, openingAnswers } from "@/lib/signup-kept-answers";
import { GOOGLE_FAILED, GOOGLE_HELD, SIGNUP_GOOGLE_PARAM } from "@/lib/signup-paths";
import { signupShopLooks } from "@/lib/signup-shop-looks";
import { signupTemplates } from "@/lib/signup-templates";
import { SignupStage } from "./signup-stage";

const LOOKS = signupShopLooks(publicEnv.NEXT_PUBLIC_STOREFRONT_ROOT_DOMAIN);
const TEMPLATES = signupTemplates();

/**
 * Rendered on the server for each visit, with what the owner typed on
 * usefermi.com already in the fields, so the HTML carries the whole form.
 * Before, the form read the link in the browser (useSearchParams), which kept
 * it out of the HTML: a spinner showed until all the page's code had run
 * (1.9 s on fast wifi, 6.8 s on a slow phone link). On the way back from
 * Google it opens on the last question, with the account and every answer.
 */
export default async function SignupPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
    const [params, jar, sent] = await Promise.all([searchParams, cookies(), headers()]);
    const cameBack = firstValue(params, SIGNUP_GOOGLE_PARAM);
    const owner = cameBack === GOOGLE_HELD ? await readGoogleOwner() : null;
    return (
        <>
            <FermiSignupPixel />
            <SignupStage
                handover={openingAnswers(params, jar.get(KEPT_ANSWERS_COOKIE)?.value)}
                google={{ offered: !isEmbeddedBrowser(sent.get("user-agent")), email: owner?.email ?? null, failed: cameBack === GOOGLE_FAILED }}
                looks={LOOKS}
                templates={TEMPLATES}
            />
        </>
    );
}
