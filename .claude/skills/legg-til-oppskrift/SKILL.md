---
name: legg-til-oppskrift
description: Add a recipe to the house recipe collection from a link (Instagram, TikTok, YouTube, a web page), a video file, a photo of a book page or handwritten note, or pasted text. Trigger when the user posts a recipe link or file, or says "legg til oppskrift", "ny oppskrift", "add this recipe", "lagre denne".
---

# Add a recipe

Every recipe is one JSON file in `recipes/<id>.json`. `scripts/lib.mjs` validates the format. The text MUST be Norwegian bokmål and MUST be scaled to 4 servings (2 adults, 2 children).

## 1. Collect the source

| Source | What to do |
|---|---|
| Instagram, TikTok, YouTube, or a video file | Decide the recipe `id` first (see step 3). Run `scripts/fetch-video.sh <url-or-file> <id>`. Then read `.work/<id>/caption.txt`, `.work/<id>/transcript.txt` (if it exists), and look at the frames in `.work/<id>/frames/`. |
| Web page | Fetch the page. Prefer the `application/ld+json` Recipe data if the page has it. |
| Photo of a book page or note | Read the image. Ask the user for the book title if it is not visible. If the photo does not show the finished dish, use the photo of the page or note as the cover image (see below). |
| Pasted text | Use it as given. |

TikTok photo posts (slideshows, `/photo/<id>` in the URL) have no video, and `fetch-video.sh` fails on them. Replace `/photo/` with `/video/` in the URL, and run `yt-dlp --skip-download --write-info-json -o post <url>`. `post.info.json` then has the post text in `description` and the first photo in `thumbnails`. Save the post text as `recipes/videos/<id>.txt`. The recipe has no `video` field.

If `yt-dlp` fails on Instagram with a login error, run again with `YTDLP_COOKIES_BROWSER=chrome` (or `safari`). If `yt-dlp` is not installed, tell the user to run `brew install yt-dlp`.

### Video backup

`fetch-video.sh` keeps a 720p copy in `recipes/videos/<id>.mp4` the post text in `recipes/videos/<id>.txt`, and the transcript (if any) in `recipes/videos/<id>.transcript.txt`. Git LFS stores the `.mp4` file (`.gitattributes` tracks `recipes/videos/*.mp4`). Before you commit, `git lfs ls-files` MUST list the video. These files MUST be committed with the recipe, and the recipe MUST have `"video": "<id>.mp4"`. The app does not show the videos yet, and the build does not publish them. If you do not add the recipe, delete all of them. `yarn validate` fails on a video that no recipe uses.

### Video analysis

The caption often has the full ingredient list. The transcript and the frames fill the gaps.

1. Read the caption and the transcript first.
2. Look at the frames in time order. Look for: ingredient packages and labels, amounts shown as on-screen text, pan and oven settings, the order of the steps, and the finished dish.
3. If an amount is not given anywhere, estimate it from the frames and the dish size. Write `"note": "anslått"` on that ingredient.
4. Write the steps from what happens in the video, in order. One action per step.
5. Pick the frame that shows the finished dish best. Extract it in full size as the cover image:
   `ffmpeg -loglevel error -y -ss <seconds> -i .work/<id>/video.mp4 -frames:v 1 -vf "scale=1080:-2" -q:v 4 recipes/images/<id>.jpg`
   The frame name gives the seconds: `t0042.jpg` is 42 s.

## 2. Convert

- Prepare ingredients (chop, slice, dice, as the ingredient notes say) before the step that cooks them. For a simple dish, do all of it in the first step. When a part is made while something else cooks, prepare that part's ingredients in the same step, so the waiting time is used: «Mens kjøttdeigen steker: skjær tomatene …». A step that starts a long task, such as putting water on to boil or heating the oven, may come first.
- When the user's own recipe gives an order (for example «lag korianderbomben først»), keep that order.
- Order the steps so everything is ready at the same time. Start the task that takes longest first (boiling potatoes, rice, marinating, heating the oven or grill), and do the shorter tasks while it runs. Say so in the step: «Gjør resten klart mens potetene koker», «Mens biffen marinerer: …». Remember the time it takes to bring water to the boil.
- Every oven step MUST say the oven mode: «over- og undervarme» or «varmluft». Give the other mode in parentheses (varmluft is about 20 °C lower), for example «Sett ovnen på 220 °C over- og undervarme (200 °C varmluft)». When the temperature changes later in the recipe, repeat the mode. Recipes from the US and the UK usually mean over- og undervarme unless they say «fan» or «convection».
- Known times: boil-in-bag rice takes 16 minutes after the water boils. Use bags as the default rice: `{ "amount": 1, "unit": "pose", "name": "jasminris", "note": "boil-in-bag à 125 g, eller 1 ½ dl løs ris" }`. One bag is enough for our 4 servings (2 adults, 2 children).
- Meat and chicken cooked as whole pieces (fillets, steaks, skewers, roasts) MUST rest 5–10 minutes before they are cut or served. Put the rest in the steps, and use the time for something else, for example the sauce. Pour the meat juices from the rest back into the sauce. Small pieces in a wok, a stew or a soup do not need to rest.
- Translate to Norwegian bokmål. Follow the `klarsprak` skill. Use the imperative in steps: «Stek», «Rør inn», «Server».
- Scale every amount to 4 servings. If the source does not say how many it serves, estimate from the amounts and say so in your reply.
- Use metric and Norwegian units: `g`, `kg`, `dl`, `l`, `ml`, `ss`, `ts`, `stk`, `fedd`, `boks`, `pk`, `klype`. Convert cups (1 cup = 2,4 dl), ounces (1 oz = 28 g), pounds (1 lb = 450 g), °F to °C. Use ingredient names a Norwegian shop has: «crème fraîche», «matfløte», «kjøttdeig».
- Kyllingfilet is always 500 g, and kyllinglårfilet (boneless thighs, with or without skin) is always 600 g for our 4 servings, whatever the source says.
- Fresh koriander is ½ plante for 4 servings: `{ "amount": 0.5, "unit": "plante", "name": "frisk koriander" }`. If a recipe uses it in two places, split the half between them.
- Give meat and fish in grams, and put the piece count in the note: `{ "amount": 500, "unit": "g", "name": "kyllingfilet", "note": "ca. 2 fileter" }`. The app scales the amount, not the note.
- Garlic is always `"unit": "fedd"`, also when the source says «1 hode» (count about 10 fedd per hode).
- Use the standard ingredient names below, so the shopping list adds them up. Put variants in the note, not the name:
  - «pepper» (note «nykvernet», «grovkvernet»). «hvit pepper» is a separate product.
  - «salt» (note «fint», «flaksalt»), «sukker», «brunt sukker».
  - «gul løk» (note «stor»). «rødløk», «sjalottløk» and «vårløk» are separate.
  - «gulrøtter» in stk, also for one.
  - «smør» (note «usaltet», «kaldt»). «kremfløte» and «matfløte» are different products.
  - «hvetemel» (note «siktet»). «hvetemel tipo 00», «pizzamel» and sammalt flour are separate.
  - «soyasaus» (note «gjerne lett»). «mørk soyasaus» is separate.
  - «riseddik», «Shaoxing-vin».
  - «nøytral olje» for oil without taste: «olje», rapsolje, solsikkeolje, soyaolje, vegetabilsk olje. Put a preference in the note («f.eks. solsikkeolje»).
  - Oils with taste keep their own name: «olivenolje», «sesamolje», «chiliolje». Olivenolje is never «nøytral olje».
  - «kjøttbuljong», «hønsebuljong», «grønnsaksbuljong», always `"unit": "terning"`.
  - «frisk ingefær» in ss or ts. «jasminris» for rice in bags.
  - «vann» (note «kaldt», «lunkent»).
- Salt, pepper and sugar are always separate ingredients, never «salt og pepper». The build fails otherwise.
- Use `"amount": null` for «etter smak» and similar.

## 3. Write `recipes/<id>.json`

`id` is the Norwegian title in lowercase with hyphens, `æ`→`ae`, `ø`→`o`, `å`→`a`. It MUST equal the file name.

```json
{
  "id": "kyllinggryte-med-kokos-og-karri",
  "title": "Kyllinggryte med kokos og karri",
  "description": "En setning om retten.",
  "servings": 4,
  "time": { "total": 30, "active": 15 },
  "effort": "enkel",
  "protein": ["kylling"],
  "tags": ["middag", "hverdag", "gryte"],
  "source": { "type": "instagram", "url": "https://www.instagram.com/reel/...", "name": "@konto" },
  "image": "kyllinggryte-med-kokos-og-karri.jpg",
  "video": "kyllinggryte-med-kokos-og-karri.mp4",
  "added": "2026-11-30",
  "ingredients": [
    { "amount": 600, "unit": "g", "name": "kyllingfilet", "note": "i biter" },
    { "amount": 4, "unit": "dl", "name": "kokosmelk" }
  ],
  "steps": ["Steg 1.", "Steg 2."],
  "tips": ["Valgfritt."]
}
```

Field rules:

- `time.total`: minutes from start to food on the table, including oven time and resting. `time.active`: minutes of hands-on work. Both are whole numbers.
- `effort`: `enkel` (few steps, everyday cooking), `middels` (several parts or some technique), `krevende` (long, many parts, or hard technique).
- `protein`: one or more of `kylling`, `kalkun`, `and`, `storfe`, `svin`, `lam`, `vilt`, `fisk`, `skalldyr`, `egg`, `vegetar`, `vegansk`. Kjøttdeig without more detail is `storfe`. Use `vegetar` only when the dish has no meat or fish.
- `tags`: lowercase Norwegian. Use the existing tags first (`grep -h '"tags"' recipes/*.json`). Typical: meal type (`middag`, `lunsj`, `frokost`, `dessert`, `bakst`, `tilbehør`), occasion (`hverdag`, `helg`, `fredag`), type (`gryte`, `suppe`, `pasta`, `langpanne`, `salat`), and `barnevennlig` when the dish suits children.
- `source.type`: `notat`, `bok`, `nettside`, `instagram`, `tiktok`, `youtube`, or `annet`. Links need `url`. Books need `name` (title and author).
- `image`: the file goes in `recipes/images/`. Keep it under 300 kB. Use a photo of the finished dish if you have one. If the user sent a photo of a book page or note and there is no good dish photo, use that photo. Crop it to landscape (about 4:3) around the title and the ingredients: `ffmpeg -loglevel error -y -i <photo> -vf "crop=iw:iw*0.75:0:ih*<top>,scale=1080:-2" -q:v 4 recipes/images/<id>.jpg`. Look at the result, and adjust `<top>` (0 to 1) until the text is in the frame.
- `video`: required when the source is a video. The backup file in `recipes/videos/`.
- `ingredients`: a flat list, or groups when the dish has parts: `[{ "group": "Saus", "items": [ ... ] }, ...]`. Do not mix both in one recipe.
- `added`: today's date.
- `course`: leave it out for main dishes. Set `"course": "tilbehør"` for sides, sauces and dips, and `"course": "bakst"` for bread, buns, cakes, scones, pancakes, waffles and pizza dough. The app shows these under their own tabs.
- `yield`: baked goods (`"course": "bakst"`) give what the recipe makes instead of servings, for example `"yield": { "amount": 1, "unit": "brød" }` or `{ "amount": 8, "unit": "pizzabunner" }`. Leave out `servings`, and do not scale to 4. The stepper in the app then changes whole batches.
- `staple`: set `"staple": true` only when the user says the dish is one of our staples («fast rett», «staple»). The app shows these as «Fast rett» and has a filter for them.
- `buy`: set `"buy": false` on an ingredient that is not bought, because it comes from another part of the recipe. Examples: marinade set aside for the sauce, stock from the pan, frying oil reused for a glaze. The shopping list leaves these out.

## 4. Check

1. Run `yarn validate`. Fix every error.
2. Run `yarn dev` and open `http://localhost:4173/#/<id>` if the user wants to see it.
3. Delete `.work/<id>/` when the recipe is done. Do not delete `recipes/videos/`.

## 5. Report

Tell the user, in Norwegian: the title, time, effort, protein, and which amounts you estimated. Do not commit, push, or publish until the user asks. See "Publish" in `CLAUDE.md`.
