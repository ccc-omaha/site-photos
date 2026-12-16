# site-photos

Keeps the photos on cccomaha.org current, using CCC's SmugMug galleries.

- Photos live in the Webflow CMS collection **Site Photos**, one item per spot on the site.
- Once a month a job proposes 3 or 4 new SmugMug photos for each spot. A person approves picks on the review page; nothing publishes without that.
- Every photo is resized for its spot, converted to AVIF, and stripped of camera and location data.
- The job finds faces and saves a focal point, so crops keep faces in frame on phones and desktops.

`launch.json` holds the launch picks. `scripts/prepare.py` downloads, crops and converts them into `out/`.
