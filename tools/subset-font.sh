#!/bin/sh
# Erzeugt fonts/ aus der vollständigen Schrift in tools/font-originals/ (55 KB → 24 KB lateinisch, 11 KB kyrillisch nur bei Bedarf).
# Fehlt ein Zeichen: Bereich hier ergänzen, ausführen, bei Kyrillisch auch unicode-range in css/main-layout.css. Braucht: pip install fonttools brotli
set -e
cd "$(dirname "$0")/.."
SRC=tools/font-originals/Roboto-SemiBold.woff2
LATIN='U+0000-00FF,U+0100-017F,U+0218-021B,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0300-0304,U+0306-0308,U+030A-030C,U+0327-0328,U+1E80-1E85,U+1E9E,U+2000-206F,U+20AC,U+2116,U+2122,U+2190-2199,U+2212,U+2215,U+2260,U+2264-2265,U+FB00-FB04,U+FEFF,U+FFFD'
CYRILLIC='U+0400-045F,U+0490-0491'
pyftsubset "$SRC" --unicodes="$LATIN" --flavor=woff2 --layout-features='*' --output-file=fonts/Roboto-SemiBold.woff2
pyftsubset "$SRC" --unicodes="$CYRILLIC" --flavor=woff2 --layout-features='*' --output-file=fonts/Roboto-SemiBold-cyrillic.woff2
