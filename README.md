# House recipes

Our household recipes as a small web app for the phone. Recipes are in Norwegian and scaled to 4 servings. The app lets you change the number of servings, tick off ingredients and steps, and keep the screen on while you cook.

## Add a recipe

Give Claude Code a link (Instagram, TikTok, YouTube, a web page), a video file, a photo of a book page, or the text. Claude follows `.claude/skills/legg-til-oppskrift/SKILL.md` and writes `recipes/<id>.json`.

When the source is a video, the repo keeps a 720p backup in `recipes/videos/` together with the post text. A short reel is 5–10 MB. The videos are stored with Git LFS, so they do not make the git history large. The site does not publish them yet.

For videos, Claude needs these tools on the machine:

```sh
brew install git-lfs && git lfs install   # stores the video backups
brew install yt-dlp          # downloads the video and caption
brew install whisper-cpp     # optional: transcribes speech in the video
curl -L -o ~/.cache/whisper/ggml-small.bin --create-dirs \
  https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-small.bin
```

`ffmpeg` is also required for frame extraction.

## Run locally

Requires Node.js 20 or newer and Yarn 1 (`brew install yarn`). The project has no dependencies, so `yarn install` only checks the lockfile.

```sh
yarn dev        # http://localhost:4173, reload to see recipe changes
yarn validate   # validate all recipes
yarn build      # build the site into dist/
```

## Publish

The workflow `.github/workflows/deploy.yml` builds `main` and deploys it to GitHub Pages. It runs only when started by hand:

- On GitHub: Actions → "Publiser til GitHub Pages" → Run workflow.
- From the terminal: `gh workflow run deploy.yml --ref main`.
- Or ask Claude to publish.

First-time setup: in the repository settings, under Pages, set Source to "GitHub Actions".

## Recipe format

See the skill file for every field. The short version:

```json
{
  "id": "ovnsbakt-laks-med-gronnsaker",
  "title": "Ovnsbakt laks med grønnsaker",
  "servings": 4,
  "time": { "total": 35, "active": 10 },
  "effort": "enkel",
  "protein": ["fisk"],
  "tags": ["middag", "hverdag"],
  "source": { "type": "notat" },
  "ingredients": [{ "amount": 600, "unit": "g", "name": "laksefilet" }],
  "steps": ["Sett ovnen på 220 °C.", "..."]
}
```

The build stops with an error if a recipe has the wrong servings, an unknown protein or effort value, or a missing field.
