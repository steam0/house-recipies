# House recipes

A mobile-first web app with the household's recipes. Static site, no dependencies, published to GitHub Pages.

## Git

This is a personal project. It is not tracked in Jira: branches and commit messages do not need a task key. The committed `.skip-jira` file turns off the Jira pre-push hook for this repo.

## Rules for recipe content

- All recipe text MUST be Norwegian bokmål.
- All recipes MUST be scaled to 4 servings (2 adults, 2 children). The build fails otherwise. Baked goods (`"course": "bakst"`) are the exception: they use `"yield"` (for example 1 brød) instead of servings.
- Every recipe MUST have time (`total`, and `active` when known), effort, and protein tags.

## Staples and shopping list

- Staples are shared and live in the recipe files: `"staple": true`. When the user asks to mark or unmark a dish as a staple, edit the file. The app shows them as «Fast rett».
- The shopping list is saved in the browser (localStorage) on each phone. It is not in the repo.
- `app/categories.js` decides where each ingredient goes in the shopping list: the store category (rules on the name) and whether it is a pantry item under «Har du dette hjemme?» (exact names in `PANTRY`). When the user says an item belongs elsewhere, edit this file.

## Add a recipe

Use the `legg-til-oppskrift` skill (`.claude/skills/legg-til-oppskrift/SKILL.md`). It covers links, videos, photos, and text.

## Layout

- `recipes/<id>.json`: one recipe per file. `recipes/images/`: cover images.
- `recipes/videos/`: backups of source videos (720p) and their post text. The `.mp4` files are in Git LFS (see `.gitattributes`). Not published to the site.
- `scripts/lib.mjs`: loads and validates recipes. The allowed protein, effort, and source values are here. If you add a value, also add the label in `app/app.js`.
- `scripts/build.mjs`: validates and builds `dist/`. `--check` validates only.
- `scripts/dev.mjs`: local server on port 4173 that reads the recipes on every reload.
- `scripts/fetch-video.sh`: downloads a video and extracts caption, frames, and transcript to `.work/`.
- `app/`: the web app (plain HTML, CSS, and ES modules). UI text is Norwegian.

## Commands

Use Yarn 1, not npm. Do not use `yarn check` to validate recipes: it is a built-in Yarn command and does not run the script.

```sh
yarn validate   # validate recipes
yarn dev        # http://localhost:4173
yarn build      # build dist/
```

## Publish

Publishing is manual. Do it only when the user asks.

1. The changes must be on `main` on GitHub (commit and push or merge first, when the user asks).
2. Run `gh workflow run deploy.yml --ref main`.
3. Follow it with `gh run watch $(gh run list --workflow deploy.yml --limit 1 --json databaseId -q '.[0].databaseId')`.
4. Report the result and the page URL to the user.
