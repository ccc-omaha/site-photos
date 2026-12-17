import { checkPass } from "../../lib/auth.mjs";
// POST /api/approve: process a photo and make it live in one spot.
// Body: { key, source: { url } | { dataUrl } | { revert: {fileId,url,alt} }, focus: {x,y}, alt }
import sharp from "sharp";
import { SPOTS, getItem, uploadAsset, setSpotPhoto } from "../../lib/webflow.mjs";
import { getStore } from "@netlify/blobs";
import { describe } from "../../lib/describe.mjs";

const SIZES = ["O", "X5", "X4", "X3", "X2", "XL", "L"];

// SmugMug: accept a photo page link or an image link, and fetch the largest size available.
async function smugmugBytes(link) {
  let img = link;
  if (!/photos\.smugmug\.com/.test(link)) {
    const html = await (await fetch(link)).text();
    const m = html.match(/<meta[^>]+property="og:image"[^>]+content="([^"]+)"/i) || html.match(/"(https:\/\/photos\.smugmug\.com\/[^"]+?\.(?:jpg|jpeg|png))"/i);
    if (!m) throw new Error("Couldn't find the photo on that page. Open the photo, right-click it and copy the image address instead.");
    img = m[1];
  }
  const cur = SIZES.find((s) => img.includes(`/${s}/`));
  const tries = cur ? SIZES.map((s) => {
    let u = img.replace(`/${cur}/`, `/${s}/`).replace(`-${cur}.`, s === "O" ? "." : `-${s}.`);
    return u;
  }) : [img];
  for (const u of tries) {
    const r = await fetch(u);
    if (r.ok && (r.headers.get("content-type") || "").startsWith("image/")) return Buffer.from(await r.arrayBuffer());
  }
  throw new Error("Couldn't download that photo from SmugMug.");
}

async function fetchBytes(source) {
  if (source.dataUrl) return Buffer.from(source.dataUrl.split(",")[1], "base64");
  if (/smugmug\.com/.test(source.url)) return smugmugBytes(source.url);
  const r = await fetch(source.url);
  if (!r.ok) throw new Error(`Couldn't download the photo (${r.status}).`);
  return Buffer.from(await r.arrayBuffer());
}

export default async (req) => {
  const denied = checkPass(req); if (denied) return denied;
  if (req.method !== "POST") return new Response("POST only", { status: 405 });
  try {
    const body = await req.json();
    const { key, source, focus, by, gallery } = body;
    let alt = (body.alt || "").trim();
    const spot = SPOTS.spots.find((s) => s.key === key);
    if (!spot) throw new Error("Unknown photo spot.");
    const item = await getItem();
    const previous = item.fieldData?.[spot.field_slug] || null;

    let image;
    if (source.revert) {
      image = { fileId: source.revert.fileId, url: source.revert.url, alt: source.revert.alt ?? null };
    } else {
      const raw = await fetchBytes(source);
      if (!alt) alt = await describe(raw, { gallery, spotTitle: spot.title });
      // Auto-rotate, strip camera and GPS data (sharp drops metadata by default), resize, AVIF.
      let img = sharp(raw, { failOn: "none" }).rotate();
      const meta = await img.metadata();
      const turned = (meta.orientation || 1) >= 5;
      const w = turned ? meta.height : meta.width;
      const h = turned ? meta.width : meta.height;
      const target = h > w ? Math.round(spot.width * 0.7) : spot.width;
      const out = await img.resize({ width: Math.min(target, w), withoutEnlargement: true }).avif({ quality: 62, effort: 3 }).toBuffer();
      const fx = Math.round(Math.max(0, Math.min(1, focus?.x ?? 0.5)) * 100);
      const fy = Math.round(Math.max(0, Math.min(1, focus?.y ?? 0.4)) * 100);
      const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, "");
      const asset = await uploadAsset(out, `site-photo-${key}-${stamp}__f${fx}-${fy}.avif`);
      image = { fileId: asset.id, url: asset.url, alt: alt || null };
    }
    await setSpotPhoto(spot.field_slug, image);

    try {
      const store = getStore("history");
      const log = (await store.get("log", { type: "json" })) || [];
      log.push({ key, at: new Date().toISOString(), by: by || null, previous, next: image });
      await store.setJSON("log", log.slice(-500));
    } catch {}
    return Response.json({ ok: true, image, previous });
  } catch (e) {
    return Response.json({ error: e.message }, { status: 500 });
  }
};

export const config = { path: "/api/approve" };
