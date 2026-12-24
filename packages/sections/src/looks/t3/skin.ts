// The part of every t3 look that reaches pages it does not draw itself
// (cart, checkout, tracking, policies): the buttons lose their hard ink
// outline and take the body face, and small print never uses a display
// face, only the titles do.

export const baseSkin = (buttonRadius: string) => `
[data-store-root]{--look-display:var(--bk-font-display)}
[data-store-root] :is([data-section-type^=cart_],[data-section-type^=checkout_],[data-section-type^=order_],[data-section-type=accordion_richtext],[data-section-type=pdp_add_to_cart],[data-section-type=sticky_cta_bar],[data-section-type=trust_strip],[data-section-type=policy_content],[data-section-type=brand_story],[data-section-type=faq_contact_split]){--bk-font-display:var(--bk-font-body)}
[data-store-root] :is([data-section-type^=cart_],[data-section-type^=checkout_],[data-section-type^=order_],[data-section-type=policy_content],[data-section-type=brand_story],[data-section-type=faq_contact_split]) :is(h1,h2){--bk-font-display:var(--look-display);font-family:var(--look-display)!important}
[data-store-root] :is(button,a).font-display.font-black{font-family:var(--bk-font-body)!important;font-weight:700;border-color:transparent!important;box-shadow:none!important;border-radius:${buttonRadius}!important}
[data-store-root] :is(a.font-display.font-black,[data-section-type^=cart_] a)[href*="wa.me"]{background:transparent!important;color:var(--bk-ink)!important;border:1.5px solid var(--bk-ink)!important;box-shadow:none!important}
`;
