# Brickhaven Tales – website

Static website for the animated series **Brickhaven Tales** (a blocky town where every lie becomes a block on your head).

- `data/site.json` – everything the site shows: links, series, characters, episodes (title, date, YouTube ID, one-line logline).
- Character `birthday` is `MM-DD` from the series bible (`bible/birthdays.md`). Only day and month are shown: birth years would spoil the 1966 flashback.
- `specials` lists long videos (16:9, linked with `watch?v=`), thumbnails in `assets/img/specials/<id>.jpg`. Same rule as episodes: before 07:00 on its date only title and date are shown; a long video with no `youtube` ID yet stays under "Coming soon" until the ID is added.
- `assets/` – stylesheet, fonts (Apache 2.0 and SIL OFL, see assets/fonts/FONTS_LICENSE.md), logo, character portraits (rendered in Blender), episode thumbnails.
- `build.py` – builds the HTML into `site/`. No dependencies beyond Python 3.
- `.github/workflows/pages.yml` – builds and deploys to GitHub Pages on every push and every day at 07:05 (GMT+7), with a backup run at 08:35.

## No spoilers
An episode appears with its thumbnail, logline and link only once it is public (07:00 GMT+7 on its date, and only if it has a YouTube ID).
Before that, only its number, title and date are listed under "Coming soon". An episode past its date that still has no YouTube ID stays under "Coming soon" instead of disappearing.

The repository is public, so anyone can read `data/site.json` and `data/vi.json` on GitHub even while the site hides an entry.
Leave `logline` empty (and the Vietnamese logline out) until the episode or long video is public; a card with an empty logline shows title and thumbnail only.

## Add an episode
1. Add an entry to `episodes` in `data/site.json` (leave `youtube` and `logline` empty until the video is public).
2. Put its vertical thumbnail at `assets/img/eps/epNN.jpg` (480×853).
3. Add its Vietnamese title under `episodes` in `data/vi.json`, and its logline once it is public (missing ones fall back to English).
4. Push. The daily build makes it appear when it goes public.

## Languages
English pages are at the site root, Vietnamese pages in `/vi/`; every page links to the other language.
All Vietnamese text lives in `data/vi.json`. Vietnamese headings use Baloo 2, because Luckiest Guy has no Vietnamese tone marks.

## Preview locally
```
python3 build.py --now 2026-12-29T09:00
python3 -m http.server -d site 8000
```

## Game page
`game.html` (and `vi/game.html`) introduces the game *Brickhaven: Lie or Not?*, marked "Coming soon".
Put the itch.io page in `site.game.itch` once it exists: the page then shows a button to it. No playable demo is embedded until the channel owner approves one.

## Shop (paused)
The shop is paused until the channel reaches 500 subscribers. While `site.shop_enabled` is `false`, Shop is left out of the menu in both languages and `shop.html` / `vi/shop.html` only redirect to the home page, so old links keep working.
To reopen it, set `site.shop_enabled` to `true` and fill `site.shop.kofi`, `site.shop.gumroad`, `site.shop.redbubble` once the stores exist.

## GitHub Pages
GitHub Pages on a free account needs a public repository. In Settings → Pages, set Source to "GitHub Actions".
