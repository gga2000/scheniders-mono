// The product page serves the sweet on its plate; the forms are plain and
// round on the same cloth.
const S = "[data-store-root]:has(.t4s-head)";

export const SINIYA_SKIN_CSS = `
${S} .bento-card,${S} button,${S} select{border-color:transparent!important}
${S} [data-section-type=pdp_gallery] section{padding:4.25rem 1.25rem .5rem}
${S} [data-section-type=pdp_gallery] .bento-card{border-radius:50%!important;border:0!important;aspect-ratio:1!important;box-shadow:0 2.2rem 2.6rem -1.8rem color-mix(in srgb,var(--bk-ink) 70%,transparent)!important}
${S} [data-section-type=pdp_gallery] .bento-card img{object-fit:cover!important;scale:1.045}
${S} [data-section-type=pdp_info_block] h1{font-weight:800;font-size:clamp(2.4rem,11vw,3.75rem);line-height:1.12}
${S} [data-section-type=pdp_info_block] section>div{text-align:center}
${S} [data-section-type=pdp_info_block] section>div>div{justify-content:center}
${S} :is([data-section-type=cart_line_items],[data-section-type=checkout_form],[data-section-type=order_tracker],[data-section-type=policy_content],[data-section-type=faq_contact_split],[data-section-type=brand_story]):first-of-type{padding-top:3rem}
${S} [data-section-type=order_timeline] h2{font-weight:800!important;font-size:clamp(3rem,14vw,5.5rem)!important;line-height:1.15!important;margin-bottom:1.5rem}
${S} .t4s-grid-box{padding-top:1.75rem}
`;
