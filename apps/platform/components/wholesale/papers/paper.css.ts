/** The papers a shop gets, on the screen and out of the printer. Names start with wsp- so nothing on the page meets them. */
export const PAPER_CSS = `
.wsp{position:relative;width:100%;max-width:460px;background:#fffdf8;color:#1f1a17;padding:22px 22px 26px;font:500 15px/1.5 var(--wsp-body,Tahoma,Arial,sans-serif);text-align:right;direction:rtl}
.wsp *{box-sizing:border-box}
.wsp :is(h2,p,table,ul){margin:0;padding:0}
.wsp :is(b,strong,h2,.wsp-big){font-family:var(--wsp-face,Tahoma,Arial,sans-serif);font-weight:700}
.wsp-head{display:flex;justify-content:space-between;align-items:flex-start;gap:16px;border-bottom:3px solid #1f1a17;padding-bottom:10px;margin-bottom:10px}
.wsp-head h2{font-size:27px;line-height:1.35;color:#6a2a35;overflow-wrap:anywhere}
.wsp-no{text-align:left;white-space:nowrap;font-size:14px;font-weight:600}
.wsp-no b{display:block;color:#c9252f;font-size:19px;line-height:1.3}
.wsp table{width:100%;border-collapse:collapse;margin:10px 0 6px}
.wsp th{font-size:13px;color:#6b5f56;font-weight:600;padding:4px 0;border-bottom:1px solid #d9ccb6;text-align:right}
.wsp td{padding:7px 0;border-bottom:1px solid #ece2d0;font-weight:600;vertical-align:top}
.wsp tr{break-inside:avoid}
.wsp :is(th,td):nth-child(n+3){text-align:left;padding-right:10px;white-space:nowrap}
.wsp td small{display:block;font-size:12.5px;color:#6b5f56;line-height:1.3}
.wsp-row{display:flex;justify-content:space-between;gap:12px;padding:4px 0;font-weight:600}
.wsp-row b{font-size:18px;line-height:1.3}
.wsp-end{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-top:8px;padding:8px 14px;background:#1f1a17;color:#fff;border-radius:10px;font-weight:700;break-inside:avoid;print-color-adjust:exact;-webkit-print-color-adjust:exact}
.wsp-end b{font-size:25px;line-height:1.3;color:#ffd29a}
.wsp-note{border-top:1px solid #ece2d0;padding-top:8px!important;margin-top:8px!important;white-space:pre-line}
.wsp-void{position:absolute;left:50%;bottom:20px;transform:translateX(-50%) rotate(-6deg);background:#fffdf8;color:#c9252f;border-radius:12px;box-shadow:0 0 0 3px #c9252f;padding:4px 18px;font-size:30px;line-height:1.4}
.wsp.is-void>:not(.wsp-void){opacity:.45}
.wsp-receipt{max-width:350px;border-radius:20px;text-align:center}
.wsp-receipt .wsp-head h2{font-size:20px}
.wsp-tick{display:grid;place-items:center;width:58px;height:58px;margin:6px auto 8px;border-radius:50%;background:#15803d;color:#fff;print-color-adjust:exact;-webkit-print-color-adjust:exact}
.wsp-tick svg{width:30px;height:30px}
.wsp-from{font-size:18px;font-weight:700}
.wsp-big{font-size:54px;line-height:1.1}
.wsp-dim{color:#6b5f56;font-weight:600}
.wsp-closed{list-style:none;margin-top:14px!important}
.wsp-cut{border-top:2px dashed #d9ccb6;margin-top:16px;padding-top:12px}
.wsp-cut b{font-size:24px}
.wsp-statement{max-width:560px}
.wsp-statement :is(th,td):nth-child(2){text-align:right;white-space:normal;padding-right:10px}
@media screen and (max-width:480px){.wsp{padding:18px 15px 22px;font-size:14px}.wsp :is(th,td):nth-child(n+3){padding-right:7px}}
`;
