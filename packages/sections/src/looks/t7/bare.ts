/** Without its marks: a shadda stands over its letter and takes no width, so
 *  a title is measured by its letters alone. */
export const bare = (text: string) => text.replace(/[\u064b-\u065f\u0670]/g, "");
