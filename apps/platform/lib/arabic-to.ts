/** A place's name after «ل» ("to"): «لبغداد», and «للبصرة» where the name starts with «ال». */
export function arabicTo(place: string): string {
    return place.startsWith("ال") ? `لل${place.slice(2)}` : `ل${place}`;
}
