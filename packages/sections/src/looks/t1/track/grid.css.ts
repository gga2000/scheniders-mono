// The Track grid: products stand in vertical lanes. The lane lines belong to
// the grid, not to the cards, so they run unbroken past a short last row and
// into the track photo under it (track_photo uses the same column count).

export const GRID_COLUMNS = "tk-grid";

export const GRID_CSS = `
.tk-gridbox,.tk-word-box,.tk-photo-lanes,.tk-cats{--ln:4px;--paint:var(--bk-ink,#f7f2e8)}
[data-section-type="product_grid"] section:has(>.tk-gridbox){padding:0}
.tk-gridbox [data-catalog-grid]{--bk-divider:var(--paint);--bk-ink-soft:var(--paint);--bk-ink-faint:color-mix(in srgb,var(--paint) 86%,var(--bk-surface))}
.tk-gridbox [data-catalog-grid]>.mb-bk-md{margin:0;padding:14px 16px;border-bottom:var(--ln) solid var(--paint)}
.tk-gridbox [data-catalog-grid]>:not(.tk-grid):not(.mb-bk-md){padding-inline:16px}
.tk-gridbox :is(input,select,button):focus-visible{outline:3px solid var(--paint);outline-offset:2px}
.tk-grid{--cols:2;--paint:var(--bk-surface);background-color:var(--bk-ink);display:grid;grid-template-columns:repeat(var(--cols),minmax(0,1fr));column-gap:var(--ln);background-image:linear-gradient(to right,transparent calc(100% - var(--ln)),var(--paint) 0);background-size:calc((100% + var(--ln))/var(--cols)) 100%;background-repeat:repeat-x}
.tk-card{position:relative;display:flex;min-width:0;flex-direction:column;padding-bottom:22px;color:var(--bk-secondary)}
.tk-card-photo{position:relative;display:block;aspect-ratio:1;overflow:hidden}
.tk-card-photo[data-cut] img{object-fit:contain;padding:5% 5% 0}
.tk-card-photo img{transition:transform .5s cubic-bezier(.2,.8,.2,1)}
.tk-card-body{display:block;padding:12px 12px 0;text-align:start}
.tk-card-name{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;font-family:var(--bk-font-display);font-weight:800;font-size:16px;line-height:1.55;padding-bottom:.15em}
.tk-card-name{text-align:left}
[class*="direction:rtl"] .tk-card-name{text-align:right}
.tk-card-price{display:block;margin-top:3px;font-weight:600;font-size:15px;font-variant-numeric:tabular-nums}
.tk-card-stock{display:block;margin-top:3px;font-weight:700;font-size:14px}
.tk-sizes{display:flex;flex-wrap:wrap;margin-top:8px;margin-inline-start:-4px}
.tk-sizes>li{position:relative;padding:0 3px;font-family:var(--bk-font-display);font-weight:800;font-size:13px;line-height:24px;font-variant-numeric:tabular-nums}
.tk-sizes>li[data-tk-stock="out"]{font-weight:500}
.tk-sizes>li[data-tk-stock="out"]::after{content:"";position:absolute;inset-inline:3px;top:50%;height:2px;background:currentColor}
.tk-card-link::after{content:"";position:absolute;inset:0}
.tk-card-link:focus-visible{outline:none}
.tk-card:has(.tk-card-link:focus-visible){outline:3px solid var(--paint);outline-offset:-6px}
.tk-word-box{container-type:inline-size;background:var(--paint);color:var(--bk-surface);border-bottom:var(--ln) solid var(--bk-surface);overflow:clip}
.tk-word{display:block;padding:.34em 16px .26em;font-family:var(--bk-font-display);font-weight:900;font-size:min(var(--word-max,96px),calc((100cqw - 32px)/(var(--len)*.6)));line-height:1.2;text-align:start;overflow-wrap:anywhere}
.tk-word-sub{padding:0 16px 16px;margin-top:-6px;font-size:16px;line-height:1.6;text-align:start;max-width:60ch}
.tk-crumb{display:flex;align-items:center;justify-content:space-between;padding-inline:16px;border-bottom:var(--ln) solid var(--paint);font-weight:700;font-size:15px}
.tk-crumb a{display:inline-flex;min-height:46px;align-items:center;gap:4px}
@media (min-width:768px){.tk-grid{--cols:3}}
@media (min-width:1024px){
.tk-gridbox,.tk-word-box,.tk-photo-lanes,.tk-cats{--ln:6px}
.tk-grid{--cols:4}
.tk-card{padding-bottom:36px}
.tk-card-body{padding:16px 20px 0}
.tk-card-name{font-size:20px}
.tk-card-price{font-size:17px}
.tk-sizes>li{font-size:16px;line-height:28px}
.tk-gridbox [data-catalog-grid]>.mb-bk-md{padding-inline:40px}
.tk-word{--word-max:176px;padding-inline:40px;font-size:min(var(--word-max),calc((100cqw - 96px)/(var(--len)*.68)))}
.tk-word-sub{padding:0 40px 24px;font-size:18px}
.tk-crumb{padding-inline:40px}
}
@media (hover:hover){.tk-card:hover .tk-card-photo img{transform:scale(1.04)}}
@media (prefers-reduced-motion:reduce){.tk-card-photo img{transition:none}}
`;
