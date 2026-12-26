/** An image, once it can be drawn. */
export function pictureOf(src: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.src = src;
  return image.decode().then(() => image);
}
