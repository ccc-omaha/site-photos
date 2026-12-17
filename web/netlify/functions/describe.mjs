import { checkPass } from "../../lib/auth.mjs";
import { describe, lastErrors } from "../../lib/describe.mjs";
// POST /api/describe { url, gallery, title } -> { alt }  (url: a SmugMug preview image)
export default async (req) => {
  const denied = checkPass(req); if (denied) return denied;
  try {
    const { url, gallery, title } = await req.json();
    if (!/^https:\/\/([a-z0-9-]+\.)*smugmug\.com\//i.test(url || "")) throw new Error("SmugMug images only.");
    const r = await fetch(url);
    if (!r.ok) throw new Error("Couldn't load the photo.");
    const alt = await describe(Buffer.from(await r.arrayBuffer()), { gallery, spotTitle: title });
    return Response.json({ alt, notes: lastErrors.length ? [...lastErrors] : undefined, env: Object.keys(process.env).filter((k) => /ANTHROPIC|AI_GATEWAY/.test(k)), gw: (process.env.NETLIFY_AI_GATEWAY_URL || "").replace(/^https?:\/\//, "").slice(0, 60) });
  } catch (e) {
    return Response.json({ error: e.message }, { status: 400 });
  }
};
export const config = { path: "/api/describe" };
