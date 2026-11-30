#!/usr/bin/env bash
# Prepares a recipe video for analysis.
#
#   scripts/fetch-video.sh <url-or-local-file> <slug>
#
# Writes to .work/<slug>/:
#   video.mp4        the video
#   info.json        metadata from yt-dlp (caption/description, uploader, URL)
#   caption.txt      the post text, which often holds the full recipe
#   frames/          stills, max ~40, named by timestamp in seconds (t0012.jpg)
#   transcript.txt   speech-to-text, if whisper is installed
#
# Also keeps a backup in the repo (use the recipe id as <slug>):
#   recipes/videos/<slug>.mp4   720p copy of the video
#   recipes/videos/<slug>.txt   the post text
#
# Needs: ffmpeg, yt-dlp (for URLs). Optional: whisper (openai-whisper) or
# whisper-cli (whisper.cpp). WHISPER_MODEL defaults to ~/.cache/whisper/ggml-small.bin.
# Instagram often needs a login: set YTDLP_COOKIES_BROWSER=chrome (or safari, firefox).
set -euo pipefail

if [[ $# -lt 2 ]]; then
  echo "Usage: $0 <url-or-local-file> <slug>" >&2
  exit 1
fi

SRC="$1"
SLUG="$2"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="$ROOT/.work/$SLUG"
MAX_FRAMES="${MAX_FRAMES:-40}"
WHISPER_MODEL="${WHISPER_MODEL:-$HOME/.cache/whisper/ggml-small.bin}"

mkdir -p "$OUT/frames"
rm -f "$OUT"/frames/*.jpg

if [[ -f "$SRC" ]]; then
  echo "Using local file $SRC"
  ffmpeg -loglevel error -y -i "$SRC" -c:v libx264 -c:a aac "$OUT/video.mp4"
else
  command -v yt-dlp >/dev/null || { echo "yt-dlp is missing. Install it with: brew install yt-dlp" >&2; exit 1; }
  COOKIES=()
  [[ -n "${YTDLP_COOKIES_BROWSER:-}" ]] && COOKIES=(--cookies-from-browser "$YTDLP_COOKIES_BROWSER")
  echo "Downloading $SRC"
  yt-dlp ${COOKIES[@]+"${COOKIES[@]}"} --no-playlist --write-info-json \
    -f "bv*[ext=mp4]+ba[ext=m4a]/b[ext=mp4]/bv*+ba/b" --merge-output-format mp4 \
    -o "$OUT/video.%(ext)s" "$SRC"
  [[ -f "$OUT/video.info.json" ]] && mv "$OUT/video.info.json" "$OUT/info.json"
fi

if [[ -f "$OUT/info.json" ]]; then
  python3 -I -c '
import json, sys
d = json.load(open(sys.argv[1]))
fields = ["title", "uploader", "channel", "webpage_url", "description"]
print("\n\n".join(f"{k}: {d[k]}" for k in fields if d.get(k)))
' "$OUT/info.json" > "$OUT/caption.txt"
fi

# Backup copy for the repo. 720p H.264 keeps a 30 s reel at about 10 MB.
# For long videos with several recipes, trim the backup to the part you use.
mkdir -p "$ROOT/recipes/videos"
# The long side is capped at 1280 px, so 720p for both portrait and landscape video.
ffmpeg -loglevel error -y -i "$OUT/video.mp4" -vf "scale='if(gt(iw,ih),min(1280,iw),-2)':'if(gt(iw,ih),-2,min(1280,ih))'" \
  -c:v libx264 -crf 26 -preset slow -c:a aac -b:a 96k -movflags +faststart \
  "$ROOT/recipes/videos/$SLUG.mp4"
[[ -f "$OUT/caption.txt" ]] && cp "$OUT/caption.txt" "$ROOT/recipes/videos/$SLUG.txt"
echo "Backup: recipes/videos/$SLUG.mp4"

DURATION="$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$OUT/video.mp4")"
INTERVAL="$(python3 -I -c "import sys; d=float(sys.argv[1]); print(max(1.0, round(d/int(sys.argv[2]), 2)))" "$DURATION" "$MAX_FRAMES")"
echo "Duration ${DURATION%.*} s, one frame every $INTERVAL s"

ffmpeg -loglevel error -y -i "$OUT/video.mp4" -vf "fps=1/$INTERVAL,scale=480:-2" -q:v 5 "$OUT/frames/f%04d.jpg"
# Rename to the timestamp so a frame can be re-extracted in full size as cover image.
for f in "$OUT"/frames/f*.jpg; do
  n="$(basename "$f" .jpg)"; n="$((10#${n#f}))"
  t="$(python3 -I -c "import sys; print(int((int(sys.argv[1]) - 1) * float(sys.argv[2])))" "$n" "$INTERVAL")"
  mv "$f" "$OUT/frames/t$(printf '%04d' "$t").jpg"
done

if command -v whisper >/dev/null; then
  echo "Transcribing with whisper"
  whisper "$OUT/video.mp4" --model "${WHISPER_SIZE:-small}" --output_format txt --output_dir "$OUT" >/dev/null
  mv "$OUT/video.txt" "$OUT/transcript.txt"
elif command -v whisper-cli >/dev/null && [[ -f "$WHISPER_MODEL" ]]; then
  echo "Transcribing with whisper.cpp"
  ffmpeg -loglevel error -y -i "$OUT/video.mp4" -ar 16000 -ac 1 "$OUT/audio.wav"
  whisper-cli -m "$WHISPER_MODEL" -l auto -otxt -of "$OUT/transcript" "$OUT/audio.wav" >/dev/null 2>&1
else
  echo "No whisper found. Skipping transcript; use caption and frames only."
fi

[[ -s "$OUT/transcript.txt" ]] && cp "$OUT/transcript.txt" "$ROOT/recipes/videos/$SLUG.transcript.txt"

echo
echo "Done: $OUT"
ls "$OUT"
