"""Make the committed brand font files smaller without changing how text looks.

Google's subset files carry more than the store can show:
  1. Every variable font covers thinner and heavier weights than the ones
     app/fonts/brand-fonts.ts declares. A browser never goes outside the
     declared weights, so those outlines are cut.
  2. The Noto and Plex Arabic files carry ~1,300 glyphs, most of them for
     languages and Quranic marks no store uses. The letters, digits and marks
     of Arabic, Kurdish and Persian (CORE) go into an extra `arabic-core` file.
     The full file stays beside it for every other character, so nothing falls
     through to another font.

Run after adding or refreshing a font file, from apps/storefront:
    pip install fonttools brotli && python3 scripts/trim-brand-fonts.py
Running it on files that are already trimmed only rewrites them.
"""

import sys
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

FONTS = Path(__file__).resolve().parent.parent / "app" / "fonts"

# The lightest and heaviest weight brand-fonts.ts declares for each family.
WEIGHTS = {
    "bricolage-grotesque": (400, 800),
    "cairo": (400, 900),
    "dm-sans": (400, 700),
    "noto-sans-arabic": (400, 700),
    "readex-pro": (400, 700),
}

# Keep in step with the arabic-core faces in app/fonts/brand-fonts.ts, which
# declare the same ranges (brand-fonts.test.ts compares the two).
CORE = (
    "U+0600-0605, U+060C, U+061B-061C, U+061F, U+0621-0655, U+0660-0671, U+0679, U+067E, U+0686, "
    "U+0688, U+0691-0692, U+0695, U+0698, U+06A4, U+06A9, U+06AF, U+06B5, U+06BA, U+06BE, U+06C0-06C3, "
    "U+06C6-06C8, U+06CA-06CB, U+06CC, U+06CE, U+06D2-06D5, U+06F0-06F9, U+200C-200E, U+2010-2011"
)

CORE_SOURCES = [
    "noto-sans-arabic/arabic.woff2",
    *(f"ibm-plex-sans-arabic/arabic-{weight}.woff2" for weight in (400, 500, 600, 700)),
]


def options() -> subset.Options:
    opts = subset.Options()
    opts.flavor = "woff2"
    opts.layout_features = ["*"]
    opts.notdef_outline = True
    opts.hinting = True
    return opts


def save(font: TTFont, path: Path) -> None:
    before = path.stat().st_size if path.exists() else 0
    subset.save_font(font, str(path), options())
    print(f"{path.relative_to(FONTS)}: {before:,} -> {path.stat().st_size:,} bytes")


def cut_weights(path: Path, low: int, high: int) -> None:
    font = TTFont(path)
    axis = next(a for a in font["fvar"].axes if a.axisTag == "wght")
    if axis.minValue >= low and axis.maxValue <= high:
        return
    limits = {"wght": (max(low, axis.minValue), min(high, axis.maxValue))}
    save(instancer.instantiateVariableFont(font, limits), path)


def cut_core(path: Path) -> None:
    font = TTFont(path)
    # Plex is a reserved name under the font licence: a changed file may not
    # carry it. The page names the face itself, so nothing reads this one.
    for record in font["name"].names:
        if record.nameID in (1, 3, 4, 6, 16):
            record.string = "StorefrontArabicCore"
    subsetter = subset.Subsetter(options())
    subsetter.populate(unicodes=subset.parse_unicodes(CORE.replace(" ", "")))
    subsetter.subset(font)
    save(font, path.with_name(path.name.replace("arabic", "arabic-core", 1)))


def main() -> int:
    for family, (low, high) in WEIGHTS.items():
        for path in sorted((FONTS / family).glob("*.woff2")):
            if "-core" not in path.name:
                cut_weights(path, low, high)
    for source in CORE_SOURCES:
        cut_core(FONTS / source)
    return 0


if __name__ == "__main__":
    sys.exit(main())
