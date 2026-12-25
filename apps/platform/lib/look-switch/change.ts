// =====================================================================
// What choosing a look writes, and what going back writes
// =====================================================================
// A shop is up to two copies: the live store its customers see, and a draft
// its merchant has not published. A look chosen for an open shop dresses both,
// each on its own, so an edit nobody published yet stays unpublished. Chosen
// "to edit first", it only waits in the draft. Before any of it, today's two
// copies are kept whole (change_store_look), and going back puts them on
// again: the pages, colours, header and footer as they were, over everything
// else as it is today.
//
// Pure: copies in, copies out. Reading and writing them is the routes' work.
// =====================================================================

import type { StoreConfigV2 } from "@scheniders/shared";
import { canonicalConfigJson, hasUnpublishedDraft } from "@/lib/store-draft";
import { dressedAs, lookOf, undressed } from "@/lib/store-dress";
import { isSignupDefault } from "@/lib/store-onboarding-state";
import { atomsOf } from "./fields";
import { isPlatformPhoto, isPlatformWord } from "./platform-words";
import { switchLook, type ShopFacts, type SwitchOptions } from "./switch-look";

/** A shop's copies. */
export interface ShopCopies {
    live: StoreConfigV2 | null;
    draft: StoreConfigV2 | null;
}

export interface ShopLooks extends ShopCopies {
    /** Its copies before the last change of look. */
    previous: ShopCopies | null;
}

/** What to write: change_store_look's arguments. */
export interface LookChange {
    /** Null leaves the live store as it is. */
    live: StoreConfigV2 | null;
    draft: StoreConfigV2 | null;
    /** The shop only waited in a look its customers never saw: the look to go
     *  back to stays the one before it. */
    keepEarlier: boolean;
}

export interface LookStatus {
    /** Its merchant opened it: customers see what they published. Before the
     *  first publish a look is only ever chosen for the draft. */
    open: boolean;
    /** The look the shop has now. */
    look: string | null;
    /** A look chosen to be edited first, waiting in the draft. */
    waiting: string | null;
    /** The look to go back to, with one tap. */
    back: { look: string | null } | null;
    /** Edits the merchant has not published. */
    unpublished: boolean;
}

export function lookStatus({ live, draft, previous }: ShopLooks): LookStatus {
    const open = live !== null && !isSignupDefault(live);
    const inHand = lookOf(draft ?? live);
    const look = open ? lookOf(live) : inHand;
    const customersSawAnother = open && previous?.live && lookOf(previous.live) !== look;
    const wore = customersSawAnother ? previous.live : (previous?.draft ?? previous?.live);
    return {
        open,
        look,
        waiting: open && draft && inHand !== look ? inHand : null,
        back: wore && lookOf(wore) !== inHand ? { look: lookOf(wore) } : null,
        unpublished: open && hasUnpublishedDraft(draft, live),
    };
}

/** The copy "your shop in this look" is shown from: what customers see, or
 *  what is being set up in a shop that never opened. */
export function shownCopy({ live, draft }: ShopCopies): StoreConfigV2 | null {
    return live !== null && !isSignupDefault(live) ? live : (draft ?? live);
}

/** Choosing a look. Null when there is no shop, no such look, or nothing to
 *  change: the shop has it, or it waits in the draft with what was edited in
 *  it, for the editor to publish. `how` is "draft" to edit it before customers
 *  see it. */
export function planChange(shop: ShopLooks, lookId: string, how: "live" | "draft", facts: ShopFacts, options: SwitchOptions = {}): LookChange | null {
    const { open, look, waiting } = lookStatus(shop);
    const { live, draft } = shop;
    const inHand = draft ?? live;
    if (!inHand || lookOf(inHand) === lookId) return null;
    const dress = (copy: StoreConfigV2) => switchLook(copy, lookId, facts, options)?.config ?? null;

    if (!open || how === "draft") {
        const dressed = dress(inHand);
        return dressed && { live: null, draft: dressed, keepEarlier: waiting !== null && shop.previous !== null };
    }

    const dressed = live && look !== lookId ? dress(live) : null;
    if (!dressed) return null;
    const pending = draft && hasUnpublishedDraft(draft, live) ? dress(draft) : null;
    // A look that only waited leaves nothing behind but what was written in it.
    const stays = pending && (waiting === null || saysMore(pending, dressed));
    return { live: dressed, draft: stays ? pending : null, keepEarlier: false };
}

/** Going back to the look before the last change. Null when there is none. */
export function planReturn(shop: ShopLooks): LookChange | null {
    const { back, open } = lookStatus(shop);
    const { live, draft, previous } = shop;
    const inHand = draft ?? live;
    const wore = previous?.draft ?? previous?.live;
    if (!back || !previous || !inHand || !wore) return null;
    const again = open && live && previous.live && lookOf(live) !== lookOf(previous.live) ? dressedAs(live, previous.live) : null;
    const pending = dressedAs(inHand, wore);
    return { live: again, draft: hasUnpublishedDraft(pending, again ?? live) ? pending : null, keepEarlier: false };
}

/** The shop once a change is written (change_store_look): today's copies are
 *  the ones to go back to. */
export function afterChange(shop: ShopLooks, change: LookChange): ShopLooks {
    return {
        live: change.live ?? shop.live,
        draft: change.draft,
        previous: change.keepEarlier && shop.previous ? shop.previous : { live: shop.live, draft: shop.draft },
    };
}

/** Whether a draft holds a word, photo, link or pick of the merchant's that
 *  the live store has not, or another setting of the shop itself. */
function saysMore(draft: StoreConfigV2, live: StoreConfigV2): boolean {
    const known = new Set(atomsOf(live, "", false).map((a) => a.value));
    const wrote = atomsOf(draft, "", false).some((a) => !known.has(a.value) && !(a.kind === "photo" ? isPlatformPhoto(a.value) : isPlatformWord(a.value)));
    return wrote || canonicalConfigJson(undressed(draft)) !== canonicalConfigJson(undressed(live));
}
