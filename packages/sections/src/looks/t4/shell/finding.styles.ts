import { LIST_TITLE, T4_ROOT } from "./base.styles";

// The shelves a store places by itself (what runs in its ads, what this
// phone opened lately, a row of other products) and the questions on a product's page. They stand
// between the look's own parts, so they keep its voice and stay quieter:
// photos in the look's own shape (`--t4-corner`, `--t4-photo`) with nothing
// drawn around them, and what is asked on the paler ground. A look whose
// forms lie on a paper of their own names it (`--t4-form`, `--t4-field`).
// The page where a shopper looks for something has no title: the field is
// it, in the look's own letters on the paler ground, or on a line where the
// look has no boxes (`--t4-find`, `--t4-find-line`, and `--t4-find-in` for
// how far in it starts).
export const SHELVES = ":is([data-section-type=ad_products],[data-section-type=seen_lately],[data-section-type=pdp_related_products]:has([data-shelf-row]))";
export const QUESTION_FORM = "[data-section-type=product_questions] details>div";
const SHELF = `${T4_ROOT} ${SHELVES}`;
const ASK = `${T4_ROOT} [data-section-type=product_questions]`;
const FIND = `${T4_ROOT} [data-section-type=product_grid]:not(:has(${LIST_TITLE})) div:has(>[data-catalog-search])`;

export const FINDING_CSS = `
${SHELF} section,${ASK} section{padding-block:2.25rem}
${SHELF} h2,${ASK} h2{font-weight:var(--t4-head,800);font-size:clamp(1.6rem,6.8vw,2.2rem);line-height:1.3}
${SHELF} ul{gap:.85rem}
${SHELF} li{width:7.4rem}
${T4_ROOT} [data-section-type=ad_products] li{width:9.5rem}
${SHELF} li>a{overflow:visible;border:0!important;border-radius:0!important;background:none!important}
${SHELF} a>div{border-radius:var(--t4-corner,0)}
${SHELF} li>a>div{aspect-ratio:var(--t4-photo,1)}
${SHELF} li>a>span{padding:.6rem 0 0}
${SHELF} li .line-clamp-2{font-size:.875rem;line-height:1.45}
${SHELF} li .tabular-nums{font-size:.875rem}
${SHELF} section>a{border-color:transparent!important;background:var(--bk-surface-alt)!important}
${ASK} :is(li,[role=status]>div,details>div){border-color:transparent!important;background:var(--t4-form,var(--bk-surface-alt))!important}
${ASK} :is(textarea,input){border:1px solid var(--t4-field-line,color-mix(in srgb,var(--bk-ink) 28%,transparent))!important;background-color:var(--t4-field,color-mix(in srgb,var(--bk-surface) 18%,white))!important}
${T4_ROOT} [data-catalog-search]{border-width:0 0 var(--t4-find-line,0);border-color:currentColor!important;background-color:var(--t4-find,var(--bk-surface-alt))!important}
${T4_ROOT} [data-catalog-search]::placeholder{color:var(--bk-ink-soft);opacity:1}
${T4_ROOT} span:has(+[data-catalog-search]){color:var(--bk-ink)!important}
${FIND}{margin-bottom:.5rem}
${FIND}>input{min-height:4.25rem;padding-inline:calc(var(--t4-find-in,1rem) + 2.6rem) 3.1rem;font-family:var(--bk-font-display)!important;font-weight:var(--t4-head,800);font-size:1.5rem;line-height:1.5}
${FIND}>span{inset-inline-start:var(--t4-find-in,1rem)}
${FIND}>span>*{font-size:1.75rem}
@media (min-width:900px){
${SHELF} li,${T4_ROOT} [data-section-type=ad_products] li{width:11rem}
${ASK} section{padding-block:3.5rem}
${FIND}{margin-bottom:1.25rem}
${FIND}>input{min-height:6.5rem;padding-inline:calc(var(--t4-find-in,1.9rem) + 3.85rem) 4.5rem;font-size:2.75rem}
${FIND}>span{inset-inline-start:var(--t4-find-in,1.9rem)}
${FIND}>span>*{font-size:2.6rem}
${FIND}>button{inset-inline-end:1.25rem;font-size:2rem}
}
`;
