#!/usr/bin/env bash
# Cut a short clip from a finished video and add a 2-second RMR end card (the still from the video's own ending).
# Usage: tools/clip.sh input.mp4 start end cta_time output.mp4
#   start/end: seconds of the part to keep. cta_time: a time in the video where the end card is on screen.
set -euo pipefail
IN="$1"; S="$2"; E="$3"; CTA="$4"; OUT="$5"
T="$(mktemp -d)"
ffmpeg -v error -y -ss "$CTA" -i "$IN" -frames:v 1 "$T/end.png"
D=$(python3 -c "print($E-$S)")
FO=$(python3 -c "print(max($D-0.25,0))")
ffmpeg -v error -y -ss "$S" -t "$D" -i "$IN" -vf "fps=30,fade=t=in:st=0:d=0.15,fade=t=out:st=$FO:d=0.25,format=yuv420p" \
  -af "afade=t=in:st=0:d=0.05,afade=t=out:st=$FO:d=0.25,aresample=48000" -c:v libx264 -profile:v high -crf 20 -c:a aac -ac 2 -ar 48000 "$T/a.mp4"
ffmpeg -v error -y -loop 1 -t 2 -i "$T/end.png" -f lavfi -t 2 -i anullsrc=r=48000:cl=stereo -vf "fps=30,fade=t=in:st=0:d=0.2,format=yuv420p" \
  -c:v libx264 -profile:v high -crf 20 -c:a aac -ar 48000 -shortest "$T/b.mp4"
printf "file '%s'\nfile '%s'\n" "$T/a.mp4" "$T/b.mp4" > "$T/list.txt"
ffmpeg -v error -y -f concat -safe 0 -i "$T/list.txt" -c copy -movflags +faststart "$OUT"
rm -rf "$T"; echo "Done: $OUT"
