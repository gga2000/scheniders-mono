/**
 * Opens a print window. Call it synchronously inside the click handler, before
 * any await, so pop-up blockers allow it. `waiting` is what it says until the
 * document is written into it.
 */
export function openPrintWindow(waiting?: string): Window | null {
    const printWindow = window.open("", "_blank", "width=600,height=800");
    if (printWindow && waiting) {
        const line = printWindow.document.createElement("p");
        line.style.cssText = "margin:40vh 0 0;text-align:center;font:600 18px system-ui,sans-serif;color:#1d1715";
        line.textContent = waiting;
        printWindow.document.body.append(line);
    }
    return printWindow;
}

/** Writes a print document into a window from openPrintWindow; its own script starts printing. */
export function writePrintWindow(printWindow: Window, html: string): void {
    printWindow.document.open();
    printWindow.document.write(html);
    printWindow.document.close();
}
