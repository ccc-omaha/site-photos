import sharp from "sharp";
// Writes the screen-reader description automatically.
// Uses Claude through Netlify AI Gateway when available (Netlify sets ANTHROPIC_API_KEY / ANTHROPIC_BASE_URL);
// otherwise falls back to a description built from the SmugMug gallery name.
const MODELS = ["claude-haiku-5-5", "claude-haiku-4-5"];

export function fallbackAlt(gallery, spotTitle) {
  const g = (gallery || "").replace(/\b\d{1,2} \d{1,2} \d{2}\b/g, "").replace(/\s+/g, " ").trim();
  const nice = g ? g.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()) : "";
  if (/^(January|February|March|April|May|June|July|August|September|October|November|December) \d+$/i.test(nice)) return "People gathered for Sunday worship at Christ Community Church";
  return nice ? `${nice} at Christ Community Church` : `${spotTitle} photo at Christ Community Church`;
}

export const lastErrors = [];
export const state = { usedAI: false };
export async function describe(buffer, { gallery, spotTitle } = {}) {
  lastErrors.length = 0; state.usedAI = false;
  const key = process.env.ANTHROPIC_API_KEY || process.env.NETLIFY_AI_GATEWAY_KEY;
  if (!key) lastErrors.push("no AI key in env: " + Object.keys(process.env).filter((k) => /AI|ANTHROPIC/.test(k)).join(","));
  if (key) {
    try {
      const jpg = await sharp(buffer, { failOn: "none" }).rotate().resize({ width: 800, withoutEnlargement: true }).jpeg({ quality: 75 }).toBuffer();
      const base = (process.env.ANTHROPIC_BASE_URL || process.env.NETLIFY_AI_GATEWAY_URL || "https://api.anthropic.com").replace(/\/$/, "");
      for (const model of MODELS) {
        const r = await fetch(`${base}/v1/messages`, {
          method: "POST",
          headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" },
          body: JSON.stringify({
            model, max_tokens: 120,
            messages: [{ role: "user", content: [
              { type: "image", source: { type: "base64", media_type: "image/jpeg", data: jpg.toString("base64") } },
              { type: "text", text: `Write alt text for this photo on a church website.${gallery ? ` It's from a photo gallery called "${gallery}".` : ""} One plain sentence, under 15 words, describing what's happening. No "image of" or "photo of". Don't name people or places, and don't mention the church name. Reply with the alt text only.` },
            ] }],
          }),
        });
        if (!r.ok) { lastErrors.push(`${model}: ${r.status} ${(await r.text()).slice(0, 200)}`); continue; }
        const j = await r.json();
        const t = j.content?.find((c) => c.type === "text")?.text?.trim().replace(/^"|"$/g, "");
        if (t) { state.usedAI = true; return t; }
      }
    } catch (e) { lastErrors.push(String(e)); }
  }
  return fallbackAlt(gallery, spotTitle);
}
export const aiAvailable = () => Boolean(process.env.ANTHROPIC_API_KEY || process.env.NETLIFY_AI_GATEWAY_KEY);
