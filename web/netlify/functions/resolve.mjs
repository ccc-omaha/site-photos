import { checkPass } from "../../lib/auth.mjs";
// GET /api/resolve?url=: turn a SmugMug photo page link into a viewable image link for the preview.
export default async (req) => {
  const denied = checkPass(req); if (denied) return denied;
  const link = new URL(req.url).searchParams.get("url") || "";
  try {
    if (!/^https:\/\/([a-z0-9-]+\.)*smugmug\.com\//i.test(link)) throw new Error("Paste a link from cccomaha.smugmug.com.");
    if (/photos\.smugmug\.com/.test(link)) return Response.json({ image: link });
    const html = await (await fetch(link)).text();
    const m = html.match(/<meta[^>]+property="og:image"[^>]+content="([^"]+)"/i) || html.match(/"(https:\/\/photos\.smugmug\.com\/[^"]+?\.(?:jpg|jpeg|png))"/i);
    if (!m) throw new Error("Couldn't find the photo on that page. Open the photo, right-click it and copy the image address instead.");
    return Response.json({ image: m[1] });
  } catch (e) {
    return Response.json({ error: e.message }, { status: 400 });
  }
};
export const config = { path: "/api/resolve" };
