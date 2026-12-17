import { checkPass } from "../../lib/auth.mjs";
// GET /api/smugmug                 -> newest galleries on cccomaha.smugmug.com (public RSS, no key needed)
// GET /api/smugmug?gallery=<link>  -> photos in that gallery: page link, thumbnail, large preview
const BASE = "https://cccomaha.smugmug.com";
const FEED = `${BASE}/hack/feed.mg?Type=nickname&Data=cccomaha&format=rss200`;
const cache = new Map(); // warm-function cache

async function cached(key, ms, fn) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.t < ms) return hit.v;
  const v = await fn();
  cache.set(key, { t: Date.now(), v });
  return v;
}
const tag = (xml, name) => (xml.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`)) || [])[1]?.trim() || "";
const unent = (s) => s.replace(/&amp;/g, "&").replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">");
const items = (xml) => xml.split("<item>").slice(1).map((s) => s.split("</item>")[0]);

async function galleries() {
  const xml = await (await fetch(FEED)).text();
  return items(xml).map((it) => {
    const url = unent(tag(it, "link"));
    return { title: unent(tag(it, "title")), url, path: url.replace(BASE + "/", ""), date: new Date(tag(it, "pubDate")).toISOString() };
  }).filter((g) => g.url.startsWith(BASE));
}

async function photos(link) {
  const html = await (await fetch(link)).text();
  const m = html.match(/feed\.mg\?Type=gallery(?:&|\\u0026|&amp;)Data=(\d+_\w+)/);
  if (!m) throw new Error("Couldn't read that gallery.");
  const xml = await (await fetch(`${BASE}/hack/feed.mg?Type=gallery&Data=${m[1]}&format=rss200`)).text();
  return items(xml).map((it) => {
    const sizes = [...it.matchAll(/<media:content url="([^"]+)"[^>]*?width="(\d+)" height="(\d+)"/g)].map((x) => ({ url: unent(x[1]), w: +x[2], h: +x[3] }));
    if (!sizes.length) return null;
    sizes.sort((a, b) => a.w - b.w);
    const thumb = sizes.find((s) => s.w >= 400) || sizes.at(-1);
    const large = sizes.find((s) => Math.max(s.w, s.h) >= 1200) || sizes.at(-1); // preview size; swaps fetch the original
    const big = sizes.at(-1);
    return { page: unent(tag(it, "link")), thumb: thumb.url, large: large.url, w: big.w, h: big.h };
  }).filter(Boolean);
}

export default async (req) => {
  const denied = checkPass(req); if (denied) return denied;
  const g = new URL(req.url).searchParams.get("gallery");
  try {
    if (g) {
      if (!g.startsWith(BASE + "/")) throw new Error("Not a CCC SmugMug gallery.");
      return Response.json({ photos: await cached("g:" + g, 30 * 60e3, () => photos(g)) }, { headers: { "cache-control": "private, max-age=600" } });
    }
    return Response.json({ galleries: await cached("list", 10 * 60e3, galleries) }, { headers: { "cache-control": "private, max-age=300" } });
  } catch (e) {
    return Response.json({ error: e.message }, { status: 502 });
  }
};
export const config = { path: "/api/smugmug" };
