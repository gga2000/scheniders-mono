// The page's own words on a sheet, for painting on the floor of a pool:
// every word where the browser put it, however the title broke into lines.

export function wordsOf(title: HTMLElement, room: DOMRect): HTMLCanvasElement {
  const density = Math.min(2, window.devicePixelRatio || 1);
  const sheet = document.createElement("canvas");
  sheet.width = Math.max(1, Math.round(room.width * density));
  sheet.height = Math.max(1, Math.round(room.height * density));
  const pen = sheet.getContext("2d");
  if (!pen) return sheet;
  const style = getComputedStyle(title);
  pen.scale(density, density);
  pen.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  pen.direction = style.direction === "rtl" ? "rtl" : "ltr";
  pen.textAlign = "center";
  pen.fillStyle = style.color;

  const walker = document.createTreeWalker(title, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    for (const found of (node.textContent ?? "").matchAll(/\S+/g)) {
      range.setStart(node, found.index);
      range.setEnd(node, found.index + found[0].length);
      const box = range.getBoundingClientRect();
      const { fontBoundingBoxAscent: up, fontBoundingBoxDescent: down } = pen.measureText(found[0]);
      pen.fillText(found[0], box.left - room.left + box.width / 2, box.top - room.top + (box.height - up - down) / 2 + up);
    }
  }
  return sheet;
}
