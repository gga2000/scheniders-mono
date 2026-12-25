import { FermiSignupPixel } from "@/components/auth/fermi-signup-pixel";
import { publicEnv } from "@/lib/env-public";
import { readSignupHandover } from "@/lib/signup-handover";
import { signupShopLooks } from "@/lib/signup-shop-looks";
import { SignupStage } from "./signup-stage";

const LOOKS = signupShopLooks(publicEnv.NEXT_PUBLIC_STOREFRONT_ROOT_DOMAIN);

/**
 * Rendered on the server for each visit, with what the owner typed on
 * usefermi.com already in the fields, so the HTML carries the whole form.
 * Before, the form read the link in the browser (useSearchParams), which kept
 * it out of the HTML: a spinner showed until all the page's code had run
 * (1.9 s on fast wifi, 6.8 s on a slow phone link).
 */
export default async function SignupPage({
    searchParams,
}: {
    searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
    const handover = readSignupHandover(await searchParams);
    return (
        <>
            <FermiSignupPixel />
            <SignupStage handover={handover} looks={LOOKS} />
        </>
    );
}
