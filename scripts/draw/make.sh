#!/bin/sh
# Draw every picture on the site. IANSUI: path to the Iansui font (Google Fonts, OFL) for the labels.
set -e
cd "$(dirname "$0")/../.."
T=$(mktemp -d); O=src/assets/drawn; mkdir -p $O
node scripts/draw/render.cjs $T lab lab-night big eyes eyes-night rubber intro hemo amoeba flagellate coccidia lungblood liverint cestode intnema tissnema arthropod
# close-ups of the things on the bench: src/lab/places.json, 40 units of room around each (MARGIN in items.ts), 3.2 px a unit
rm -f $O/d-*.webp
node -e 'const p=require("./src/lab/places.json");for(const [n,[x,y,w,h]] of Object.entries(p)){const l=Math.max(0,x-40),t=Math.max(0,y-40),r=Math.min(2400,x+w+40),b=Math.min(1120,y+h+40);console.log(n,`${Math.round((r-l)*3.2)}x${Math.round((b-t)*3.2)}+${Math.round(l*3.2)}+${Math.round(t*3.2)}`)}' > $T/list
convert $T/big.png $T/big.mpc
while read n g; do convert $T/big.mpc -crop $g +repage -resize '1500x1500>' -quality 74 $O/d-$n.webp; done < $T/list
rm $T/big.*
for f in $T/*.png; do convert $f -quality ${Q:-76} $O/$(basename $f .png).webp; done
# hosts, places and stages for the life cycles: only the ones scripts/learn-content/life_scenes.py uses
mkdir $T/l; L=src/assets/life; mkdir -p $L; rm -f $L/*.webp; node scripts/draw/render.cjs $T/l $(python3 scripts/learn-content/life_scenes.py)
for f in $T/l/*.png; do convert $f -quality 70 -define webp:alpha-quality=70 -define webp:method=6 $L/$(basename $f .png).webp; done
# the labelled pictures of 形態辨識: only the ones scripts/learn-content/drawings.py uses
mkdir $T/m; M=src/assets/morph; mkdir -p $M; rm -f $M/*.webp; node scripts/draw/render.cjs --labels scripts/learn-content/drawings.json
node scripts/draw/render.cjs $T/m $(python3 scripts/learn-content/drawings.py)
for f in $T/m/*.png; do n=$(basename $f .png); convert $f -quality 72 -define webp:alpha-quality=70 -define webp:method=6 $M/${n#morph-}.webp; done
# the opening has to arrive before the program does, so it is kept small
mkdir $T/o; node scripts/draw/render.cjs $T/o boot-trypanosome boot-giardia boot-microfilaria boot-cell boot-cyst boot-grain boot-word-trypanosome boot-word-giardia boot-word-microfilaria
for f in $T/o/*.png; do convert $f -quality 50 -define webp:alpha-quality=60 -define webp:method=6 $O/$(basename $f .png).webp; done
# one drawing for each of the 84 parasites and vectors (src/lib/portraits.json)
mkdir $T/t; C=src/assets/species; mkdir -p $C; rm -f $C/*.webp
node -p 'require("./src/lib/portraits.json").map(t => "sp-" + t.id).join("\n")' | xargs -n 14 node scripts/draw/render.cjs $T/t
for f in $T/t/*.png; do n=$(basename $f .png); convert $f -resize 448x448 -quality 72 -define webp:alpha-quality=70 -define webp:method=6 $C/${n#sp-}.webp; done
rm -r $T
