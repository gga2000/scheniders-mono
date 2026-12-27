import { NextResponse } from "next/server";
import type { z } from "zod";
import type { CreatedShop, ShopCreation, ShopSetup } from "@/lib/signup-shop";
import { TRIAL_DAYS } from "@/lib/trial";

/** What the sign-up page is told, by /api/auth/signup and /api/auth/signup/google. */

/** A body that does not read as a sign-up. `field` lets the form show the problem under the field it is about. */
export function invalidSignup(error: z.ZodError): NextResponse {
    const issue = error.issues[0];
    const field = typeof issue?.path[0] === "string" ? issue.path[0] : null;
    return NextResponse.json({ error: issue?.message ?? "Invalid sign-up details", code: "invalid", field }, { status: 400 });
}

/** `suggestion`: a free address close to the one asked for. */
export function slugTaken(suggestion?: string): NextResponse {
    return NextResponse.json({ error: "This store address is taken.", code: "slug_taken", suggestion }, { status: 409 });
}

/** The account is an owner's or a team member's already: one account opens one shop. */
export function hasShop(): NextResponse {
    return NextResponse.json({ error: "This account already has a store.", code: "has_shop" }, { status: 409 });
}

export function shopNotMade(creation: Extract<ShopCreation, { ok: false }>): NextResponse {
    if (creation.reason === "slug_taken") return slugTaken();
    if (creation.reason === "has_shop") return hasShop();
    return NextResponse.json({ error: creation.message }, { status: 500 });
}

/** The shop is made. `account` is what the page needs to know about its owner's account. */
export function shopMade(userId: string, shop: CreatedShop, setup: ShopSetup, account: Record<string, unknown>): NextResponse {
    return NextResponse.json(
        {
            success: true,
            partial_failure: setup.halfMade || undefined,
            setup_errors: setup.errors.length > 0 ? setup.errors : undefined,
            user_id: userId,
            tenant_id: shop.id,
            tenant_slug: shop.slug,
            trial_ends_at: setup.trialEndsAt,
            ...account,
            message: setup.halfMade
                ? "Account created but some setup steps failed. An admin will review your account shortly."
                : `Account created! You have a ${TRIAL_DAYS}-day free trial.`,
        },
        // It carries the new owner's session cookies.
        { status: 201, headers: { "Cache-Control": "no-store" } },
    );
}
