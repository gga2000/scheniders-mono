/** A film that is slower than this starts on its first frame instead of holding the scene before it. */
const FILM_WAIT_MS = 6000;

function canPlay(film: HTMLVideoElement): Promise<void> {
    if (film.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA) return Promise.resolve();
    return new Promise((resolve) => {
        const done = () => resolve();
        film.addEventListener("canplay", done, { once: true });
        film.addEventListener("error", done, { once: true });
        window.setTimeout(done, FILM_WAIT_MS);
    });
}

/**
 * Once every picture of a scene can be drawn at once and its film can play, so
 * a slow connection holds the scene on the screen and never shows a half one.
 * A picture that cannot be had does not hold the rest.
 */
export async function arrived(scene: HTMLElement): Promise<void> {
    const pictures = [...scene.querySelectorAll("img")].map((img) => img.decode().catch(() => undefined));
    const films = [...scene.querySelectorAll("video")].map(canPlay);
    await Promise.all([...pictures, ...films]);
}
