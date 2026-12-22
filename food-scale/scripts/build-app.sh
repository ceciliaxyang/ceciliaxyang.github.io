#!/bin/sh
# Copies just the chart's own files into www/, the folder Capacitor packs into the app.
# Left out: tools/ (sticker lab), gallery.html, style-options.html and js/photo-picks.js, which are for making the
# chart, not for using it. The headline font is bundled (fonts/) instead of loaded from Google Fonts, so the app
# starts at once and works offline.
set -e
cd "$(dirname "$0")/.."
rm -rf www && mkdir -p www/css www/js www/fonts www/stickers
# no pinch-zoom in the app (the website keeps it), and fonts/fonts.css in place of Google Fonts
perl -ne 's|initial-scale=1, viewport-fit=cover|initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover|; next if /fonts\.(googleapis|gstatic)\.com/; s|(<link rel="stylesheet" href="css/style.css[^"]*">)|<link rel="stylesheet" href="fonts/fonts.css">\n$1|; print' index.html > www/index.html
# credits.html (the website's credits page, with links) stays out: in the app, Picture credits is plain text
cp css/style.css www/css/
cp js/app.js js/foods.js www/js/
cp fonts/*.woff2 fonts/fonts.css www/fonts/
# every finished sticker (not the sticker lab's zz-test try-outs)
for f in stickers/*.webp; do case "$(basename "$f")" in zz-test-*) ;; *) cp "$f" www/stickers/ ;; esac; done
cp stickers/credits.json www/stickers/
mkdir -p www/voices && cp voices/*.mp4 www/voices/ # recorded food names for Read aloud
# A food only goes in the app once it has its sticker: foods still waiting for a photo are left out
HAVE=$(cd www/stickers && ls *.webp | sed 's/\.webp$//' | awk '{printf "%s\"%s\"", (NR>1?",":""), $0}')
printf '\n// build-app: only foods that have a sticker\nwindow.FOODS = window.FOODS.filter(f => new Set([%s]).has(f.id));\n' "$HAVE" >> www/js/foods.js
grep -q "googleapis" www/index.html && { echo "build-app: a Google Fonts link is still in www/index.html" >&2; exit 1; }
grep -q "fonts/fonts.css" www/index.html || { echo "build-app: the bundled font link is missing from www/index.html" >&2; exit 1; }
echo "www/ ready: $(ls www/stickers/*.webp | wc -l | tr -d ' ') stickers"
