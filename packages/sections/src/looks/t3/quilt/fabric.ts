// The cloth every Quilt piece is cut from: plain colours, three small
// prints drawn in CSS, and the running stitch that holds each patch.

export const FABRIC_CSS = `
.patch{position:relative;isolation:isolate}
.patch::after{content:"";position:absolute;inset:7px;border:2px dashed rgb(255 250 240/.85);border-radius:3px;pointer-events:none;z-index:2}
.patch-ink::after{border-color:rgb(31 43 77/.38)}
.patch::before{content:"";position:absolute;inset:0;box-shadow:inset 0 0 22px rgb(31 43 77/.16),inset 0 1px 0 rgb(255 255 255/.35),inset 0 -1px 0 rgb(31 43 77/.18);pointer-events:none;z-index:1}
.print-gingham{background-color:#fffaf0;background-image:linear-gradient(rgb(116 143 104/.5) 50%,transparent 50%),linear-gradient(90deg,rgb(116 143 104/.5) 50%,transparent 50%);background-size:26px 26px}
.print-dots{background-color:#9c3a26;background-image:radial-gradient(#fbe9d8 2.2px,transparent 2.6px),radial-gradient(#fbe9d8 2.2px,transparent 2.6px);background-size:26px 26px;background-position:0 0,13px 13px}
.print-stripe{background:repeating-linear-gradient(90deg,#f1d58a 0 12px,#fbeec6 12px 20px)}
`;
