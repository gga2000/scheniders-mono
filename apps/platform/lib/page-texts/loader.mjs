/*
 * Makes an entry file import its own Arabic texts before anything else
 * (lib/page-texts/sort.ts). It runs in production builds only (next.config.ts).
 */
import { dirname, relative } from "node:path";

const DIRECTIVES = /^(?:\s|\/\/[^\n]*\n|\/\*[\s\S]*?\*\/|["']use client["'];?)*/;

/**
 * @this {{ resourcePath: string, getOptions(): { texts: string } }}
 * @param {string} source
 */
export default function pageTextsLoader(source) {
    const path = relative(dirname(this.resourcePath), this.getOptions().texts).replaceAll("\\", "/");
    const [directives] = DIRECTIVES.exec(source);
    // On the same line, so the lines in an error report still match the file.
    return `${directives}import ${JSON.stringify(path)};${source.slice(directives.length)}`;
}
