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

## Put releases on hold
`site.hold_from` in `data/site.json` (a date such as `"2027-01-02"`) hides every episode and long video dated on or after that day: no card, no "Coming soon" line, no thumbnail file. A new character whose debut falls in the hold keeps the mystery card, without a date.
To resume: put the new dates in, then set `hold_from` to `""`. On hold since 01/01/2027 (owner's decision).

## Add an episode
1. Add an entry to `episodes` in `data/site.json` (leave `youtube` and `logline` empty until the video is public).
2. Put its vertical thumbnail at `assets/img/eps/epNN.jpg` (480×853).
3. Add its Vietnamese title under `episodes` in `data/vi.json`, and its logline once it is public (missing ones fall back to English).
4. Push. The daily build makes it appear when it goes public.

## Languages
English pages are at the site root, Vietnamese pages in `/vi/`; every page links to the other language.
All Vietnamese text lives in `data/vi.json`. Vietnamese headings use Baloo 2, because Luckiest Guy has no Vietnamese tone marks.

## Links without .html
Every link on the site leaves out `.html` (`/shop`, `/vi/episodes`, `/` for the home page): `clean_urls()` in `build.py` rewrites the finished pages, and the JavaScript in `assets/` writes its links the same way. Files keep their names; GitHub Pages serves `shop.html` for `/shop`. Old addresses that end in `.html` keep working.

## Preview locally
```
python3 build.py --now 2026-12-29T09:00
python3 tools/serve.py site 8000
```
`tools/serve.py` maps `/shop` to `shop.html` the way GitHub Pages does; plain `python3 -m http.server` would answer 404 for links without `.html`.

## Game page
`game.html` (and the same page in every language) introduces the game *Brickhaven: Lie or Not?* and links to the free demo at `/play/` (owner's OK, 28/12/2026).
- `play/` is the demo exactly as built in the private repo (`game/dist/demo/`: cases 1–2 and 10 Quick Play lines, about 3.7 MB). Never copy `dist/full/` here: this repository is public. To update it, rebuild there and replace the whole folder.
- Put the itch.io page in `site.game.itch` once it exists: the page then also shows a button to the full game, and the "coming soon" note goes away. Put the same link in the game's own `game/config.json` and rebuild, so the button inside the demo appears too.

## Shop
`site.shop_enabled` is `true` (owner's decision, 24/12/2026): Shop is in the menu in both languages.
Set it to `false` to hide it: Shop leaves the menu and every shop page is built with `<meta name="robots" content="noindex">`, still reachable by direct link.

The cart lives in `localStorage`, and checkout splits it by store (itch.io, Ko-fi, Shopee / TikTok Shop). While a store link is empty, that group stops at "Checkout opens soon, no payment was taken".

### VietQR payments (owner's decision, 24/12/2026)
Customers in Vietnam can pay for downloads and printed items on the site by VietQR. The game stays on itch.io; tips and memberships stay on Ko-fi; buyers abroad keep using Ko-fi / itch.io.

- Off until `site.pay.supabase_url` and `site.pay.supabase_anon_key` are filled in. While they are empty the site builds exactly as without payments (no account, admin, privacy or terms pages, no extra scripts).
- Backend: Supabase (Postgres with row level security, Auth, a private Storage bucket `digital`, Edge Functions in `supabase/functions/`) and payOS for the QR. The browser never sends prices: `create-order` recomputes them, digital prices from `catalog_items`, print prices and stock from the sales sheet. Paid orders are appended to the sheet's Đơn hàng tab with Kênh = Website.
- Front end: `assets/pay.js` (+ `assets/vendor/supabase.js`, supabase-js 2.121.0, MIT). Pages: `account.html` (email code, Google, password; orders, downloads, delete account), `admin.html` (owner only, by `admin_emails` in the `settings` table), `privacy.html`, `terms.html`. Contact, shipping days, return days and seller come from `site.pay`.
- Secrets live only in Supabase → Edge Functions → Secrets, never in this repo. The step-by-step setup guide is in the private repo: `shop/HUONG_DAN_THANH_TOAN.md`.
- Tests: `deno test --allow-env supabase/tests/*_test.ts` (pricing, payOS signatures, sheet rows); `supabase/tests/ui_e2e.js` drives the whole checkout in Chromium against a mocked backend.
- The daily build also calls the public `catalog` function so a free Supabase project is not paused for inactivity.

- Products, prices and variants: `data/shop.json` (`"price": null` shows "Price coming soon"; `available_from` hides a variant until that date). Vietnamese text: `shop` in `data/vi.json`.
- Store links: `site.shop.kofi`, `site.shop.shopee`, `site.shop.tiktok` and `site.game.itch` in `data/site.json`. A product or variant can override them with `"links": {"kofi": "..."}`.
- Pages are generated by `shop_build.py`; styles and cart logic in `assets/shop.css` and `assets/shop.js`; images in `assets/shop/` (web-size mockups only, never the files that are sold).

## GitHub Pages
GitHub Pages on a free account needs a public repository. In Settings → Pages, set Source to "GitHub Actions".

### Custom domain
The site is served at https://brickhaventales.com/ (domain registered 24/12/2026 at Mat Bao, expires 24/12/2027).
The domain is set in Settings → Pages → Custom domain (with a GitHub Actions deploy no `CNAME` file is needed) and verified in the account's Pages settings.
DNS: four `A` and four `AAAA` records at `@` pointing to GitHub Pages, `CNAME www → bapngotruong.github.io`, plus the `_github-pages-challenge-bapngotruong` TXT record. Keep `site.url` in `data/site.json` in step with the domain.
`brickhaventales.cloud` only forwards to the `.com`.
