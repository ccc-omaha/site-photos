# site-photos

Keeps the photos on cccomaha.org current, using CCC's SmugMug galleries.

- Photos live in the Webflow CMS collection **Site Photos**, one item per spot on the site.
- Once a month a job proposes 3 or 4 new SmugMug photos for each spot. A person approves picks on the review page; nothing publishes without that.
- Every photo is resized for its spot, converted to AVIF, and stripped of camera and location data.
- The job finds faces and saves a focal point, so crops keep faces in frame on phones and desktops.

`launch.json` holds the launch picks. `scripts/prepare.py` downloads, crops and converts them into `out/`.

## Live as of Dec 16, 2026

`spots.json` maps all 47 photo spots to the exact Webflow elements they fill, plus the current approved asset for each. 26 spots got new photos at launch and 21 kept their current ones.

The face focus rides in each file name (`__f68-35` means object-position 68% 35%). A site-wide footer script in Webflow, **SitePhotoFocus**, reads it and keeps faces in frame at every screen size.

## Review site (`web/`)

A small private site on Netlify (project `ccc-site-photos`, Comm Team) for swapping any photo on cccomaha.org without opening Webflow:

- `web/public/index.html` – the page: every spot grouped by page, the live photo, seasonal options (carousel), and "Swap photo" (SmugMug link or upload, click the face to set focus, desktop/phone crop preview).
- `web/netlify/functions/` – `spots` (reads the live photos from Webflow), `approve` (converts to AVIF, strips metadata, uploads to Webflow, updates the CMS and publishes), `resolve` (turns a SmugMug page link into an image link).
- Needs `WEBFLOW_TOKEN` in Netlify environment variables (site token with Assets, CMS and Sites read/write).

How the site is wired: every photo spot on cccomaha.org sits inside a one-item Collection List bound to the **Site Photos → Current photos** CMS item (one image field per spot). Changing a field and publishing the item swaps the photo; no Designer work or full-site publish needed.
