// A look can light its photos in the shop's main colour: a layer over each one
// changes only its hue, in the colour the box around it names as
// `--photo-light` (`takesTheLight` in looks/t2/nightdesk/css). A copy that flies
// over the page lies outside that box, so it takes the layer along.

/** What the copy of a photo flies in: the copy, and over it the light the page gives that photo. */
export function sheetFor(photo: HTMLImageElement, copy: HTMLImageElement): HTMLElement {
  const sheet = document.createElement("div");
  sheet.append(copy);
  const colour = getComputedStyle(photo).getPropertyValue("--photo-light").trim();
  if (colour) {
    const light = document.createElement("div");
    light.style.cssText = `position:absolute;inset:0;background:${colour};mix-blend-mode:hue`;
    sheet.append(light);
  }
  return sheet;
}
