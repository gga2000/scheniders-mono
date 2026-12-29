"use client";

import { useEffect, useRef, useState } from "react";

const carriesFiles = (event: DragEvent) => event.dataTransfer?.types.includes("Files") ?? false;

/**
 * Files dragged from the computer and let go anywhere on the page. Without it
 * the browser leaves the page to show the file. True while they are held over it.
 */
export function useDroppedPhotos(enabled: boolean, onFiles: (files: File[]) => void): boolean {
    const [over, setOver] = useState(false);
    const take = useRef(onFiles);
    useEffect(() => {
        take.current = onFiles;
    }, [onFiles]);

    useEffect(() => {
        if (!enabled) return;
        const hold = (event: DragEvent) => {
            if (!carriesFiles(event)) return;
            event.preventDefault();
            setOver(true);
        };
        const leave = (event: DragEvent) => {
            // Moving from one element to the next leaves too; only the window's edge has nothing after it.
            if (event.relatedTarget === null) setOver(false);
        };
        const drop = (event: DragEvent) => {
            if (!carriesFiles(event)) return;
            event.preventDefault();
            setOver(false);
            const files = Array.from(event.dataTransfer?.files ?? []);
            if (files.length > 0) take.current(files);
        };
        window.addEventListener("dragover", hold);
        window.addEventListener("dragleave", leave);
        window.addEventListener("drop", drop);
        return () => {
            window.removeEventListener("dragover", hold);
            window.removeEventListener("dragleave", leave);
            window.removeEventListener("drop", drop);
            setOver(false);
        };
    }, [enabled]);
    return over;
}
