/** The parts of what someone typed or pasted: one thing each. */
export function splitList(text: string): string[] {
  return text
    .split(/[\n,،؛;]+/)
    .map((line) => line.trim())
    .filter(Boolean);
}
