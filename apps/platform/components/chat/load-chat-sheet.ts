/** The chat window's code, downloaded when someone goes to open it. */
export const loadChatSheet = () => import("./chat-sheet").then((m) => m.ChatSheet);
